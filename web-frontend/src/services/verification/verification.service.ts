import { managementApiPath } from "@/services/management/portal";
import { refreshManagementCounts } from "@/services/management/navigation.service";
import { TABLE_PAGE_SIZE } from "@/lib/table-pagination";
import { apiGet, apiPost, resolveAssetUrl } from "@/services/http";
import type {
  BackendVerificationRecord,
  BackendSelfDriveCustomer,
  DocumentType,
  FileType,
  VerificationRecord,
  VerificationStatus,
  SelfDriveCustomer,
  SelfDriveCustomerPage,
  SelfDriveStatusFilter,
} from "./types";

const DOCUMENT_TYPE_LABELS: Record<string, DocumentType> = {
  proof_of_billing: "Proof of Address",
  drivers_license: "Driver's License",
};

const STATUS_MAP: Record<string, VerificationStatus> = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
};

function resolveDocumentUrl(url?: string | null) {
  return resolveAssetUrl(url) ?? "";
}

function getDocumentType(record: BackendVerificationRecord): DocumentType {
  if (record.name === "Proof of Address" || record.name === "Driver's License") {
    return record.name;
  }

  const label = DOCUMENT_TYPE_LABELS[record.documentType ?? ""];
  if (!label) throw new Error("Unsupported verification document type.");
  return label;
}

function getStatus(status?: string): VerificationStatus {
  return STATUS_MAP[status ?? ""] ?? "pending";
}

function getFileType(fileType?: string): FileType {
  return fileType === "pdf" ? "pdf" : "image";
}

function toVerificationRecord(record: BackendVerificationRecord): VerificationRecord {
  const documentUrl = resolveDocumentUrl(record.fileUrl);
  const documentFrontUrl = resolveDocumentUrl(record.frontFileUrl) || documentUrl;
  const documentBackUrl = resolveDocumentUrl(record.backFileUrl);

  return {
    id: record.verificationId ?? `VRF-${String(record.id).padStart(3, "0")}`,
    backendId: record.id,
    customerName: record.customer?.name ?? "Unknown Customer",
    email: record.customer?.email ?? "Not provided",
    contactNumber: record.customer?.contactNumber ?? "Not provided",
    dateOfBirth: record.customer?.dateOfBirth ?? undefined,
    age: record.customer?.age ?? undefined,
    address: record.customer?.address ?? undefined,
    documentType: getDocumentType(record),
    documentNumber: record.documentNumber ?? undefined,
    licenseName: record.fullName ?? undefined,
    licenseAddress: record.address ?? undefined,
    dlCodes: record.dlCodes ?? undefined,
    expiresAt: record.expiresAt ?? undefined,
    documentUrl,
    documentFrontUrl: documentFrontUrl || undefined,
    documentBackUrl: documentBackUrl || undefined,
    fileType: getFileType(record.fileType),
    submittedAt: record.submittedAt ?? new Date().toISOString(),
    status: getStatus(record.statusKey),
    reviewedBy: record.reviewedBy ?? undefined,
    reviewedAt: record.reviewedAt ?? undefined,
    rejectionComment: record.rejectionReason ?? undefined,
  };
}

function toCustomer(customer: BackendSelfDriveCustomer): SelfDriveCustomer {
  return {
    ...customer,
    documents: customer.documents?.map(({ type, document }) => ({
      type,
      document: document ? toVerificationRecord(document) : null,
    })),
  };
}

export async function getSelfDriveCustomers(params: {
  search?: string;
  status: SelfDriveStatusFilter;
  page: number;
}): Promise<SelfDriveCustomerPage> {
  const query = new URLSearchParams({ page: String(params.page), per_page: String(TABLE_PAGE_SIZE) });
  if (params.search) query.set("search", params.search);
  if (params.status !== "all") query.set("eligibility", params.status);
  const response = await apiGet<BackendSelfDriveCustomer[]>(managementApiPath(`/self-drive-verification/customers?${query}`));
  const meta = response.meta ?? {};
  const summary = (meta.summary ?? {}) as Partial<SelfDriveCustomerPage["summary"]>;

  return {
    customers: response.data.map(toCustomer),
    currentPage: Number(meta.current_page ?? params.page),
    lastPage: Number(meta.last_page ?? 1),
    total: Number(meta.total ?? 0),
    summary: {
      total: Number(summary.total ?? 0),
      eligible: Number(summary.eligible ?? 0),
      notEligible: Number(summary.notEligible ?? 0),
    },
  };
}

export async function getSelfDriveCustomer(id: number): Promise<SelfDriveCustomer> {
  const response = await apiGet<BackendSelfDriveCustomer>(managementApiPath(`/self-drive-verification/customers/${id}`));
  return toCustomer(response.data);
}

export async function approveVerification(record: VerificationRecord) {
  const response = await apiPost<BackendVerificationRecord>(managementApiPath(`/document-verification/${record.backendId}/approve`));

  refreshManagementCounts();
  return toVerificationRecord(response.data);
}

export async function rejectVerification(record: VerificationRecord, rejectionReason: string) {
  const response = await apiPost<BackendVerificationRecord>(
    managementApiPath(`/document-verification/${record.backendId}/reject`),
    {
      rejection_reason: rejectionReason,
    },
  );

  refreshManagementCounts();
  return toVerificationRecord(response.data);
}
