"use client";

import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { updatePersonnelPhoto } from "@/services/personnel/personnel.service";

import { useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { appToast } from "@/lib/toast";
import {
  Eye,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  User,
  Upload,
} from "lucide-react";
import {
  FormDialogContent,
  FormDialogFooter,
  FormDialogHeader,
} from "@/components/common/forms/FormDialogLayout";
import { InputWithLabel } from "@/components/common/forms/InputWithLabel";
import { SelectWithLabel } from "@/components/common/forms/SelectWithLabel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { PersonnelRole, PersonnelUser } from "@/services/personnel";
import { ApiError } from "@/services/http";
import {
  createPersonnelAccountSchema,
  personnelPhotoSchema,
  sanitizeMobileNumber,
  sanitizePersonName,
  type PersonnelAccountFormValues,
} from "@/validations/personnel/schemas";
import { FormFieldError } from "@/components/common/forms/FormFieldError";

type PersonnelAccountFormMode = "add" | "edit" | "view";

type PersonnelAccountFormProps = {
  open: boolean;
  mode: PersonnelAccountFormMode;
  personnel?: PersonnelUser | null;
  roles: PersonnelRole[];
  category?: "staff" | "driver" | "admin";
  onOpenChange: (open: boolean) => void;
  onSave: (values: PersonnelAccountFormValues) => Promise<void>;
};

export function PersonnelAccountForm({
  open,
  mode,
  personnel,
  roles,
  category,
  onOpenChange,
  onSave,
}: PersonnelAccountFormProps) {
  const isViewMode = mode === "view";
  const [photoUrl, setPhotoUrl] = useState(personnel?.photoUrl ?? null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const changePhoto = async (photo: File | null) => {
    if (!personnel) return;
    if (photo && !personnelPhotoSchema.safeParse(photo).success) { appToast.error("Choose a JPEG, PNG or WebP image under 5 MB."); return; }
    setPhotoBusy(true);
    try { const result = await updatePersonnelPhoto(personnel.id, photo); setPhotoUrl(result.photoUrl ?? null); appToast.success("Profile photo updated."); }
    catch (error) { appToast.error(error instanceof ApiError ? error.errors?.photo?.[0] ?? error.message : "Could not update the profile photo."); }
    finally { setPhotoBusy(false); }
  };
  const formSchema = useMemo(
    () => createPersonnelAccountSchema(mode === "add"),
    [mode],
  );
  const initialForm = useMemo<PersonnelAccountFormValues>(() => ({
    firstName: personnel?.firstName ?? "",
    lastName: personnel?.lastName ?? "",
    phoneNumber: personnel?.phoneNumber ?? "",
    email: personnel?.email ?? "",
    password: "",
    passwordConfirmation: "",
    role: personnel?.role.name ?? category ?? roles[0]?.name ?? "driver",
    status: personnel?.isActive === false ? "inactive" : "active",
  }), [personnel, category, roles]);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PersonnelAccountFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: initialForm,
  });

  const selectedRole = useWatch({ control, name: "role" });
  const selectedStatus = useWatch({ control, name: "status" });
  const firstNameField = register("firstName");
  const lastNameField = register("lastName");
  const phoneNumberField = register("phoneNumber");

  const resetForm = () => {
    reset(initialForm);
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (isSubmitting || photoBusy) return;
    if (!nextOpen) {
      resetForm();
    }

    onOpenChange(nextOpen);
  };

  const handleCancel = () => {
    if (isSubmitting || photoBusy) return;
    resetForm();
    onOpenChange(false);
  };

  const handleSave = async (values: PersonnelAccountFormValues) => {
    try {
      await onSave(values);
      appToast.success(
        mode === "add"
          ? category === "admin" ? "Admin account created successfully." : "Personnel account created successfully."
          : "Personnel account updated successfully.",
      );
      resetForm();
      onOpenChange(false);
    } catch (error) {
      let hasFieldErrors = false;

      if (error instanceof ApiError && error.errors) {
        const fieldMap: Record<string, keyof PersonnelAccountFormValues> = {
          email: "email",
          first_name: "firstName",
          is_active: "status",
          last_name: "lastName",
          password: "password",
          password_confirmation: "passwordConfirmation",
          phone_number: "phoneNumber",
          role: "role",
        };

        Object.entries(error.errors).forEach(([serverField, messages]) => {
          const field = fieldMap[serverField];
          const message = messages[0];

          if (field && message) {
            setError(field, { message, type: "server" });
            hasFieldErrors = true;
          }
        });
      }

      if (!hasFieldErrors) {
        setError("root", { type: "server", message: "The personnel account could not be saved. Please try again." });
      }

      appToast.error(
        hasFieldErrors
          ? "Check the highlighted personnel account fields."
          : mode === "add"
            ? "The personnel account could not be created. Please try again."
            : "The personnel account could not be updated. Please try again.",
      );
    }
  };

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (photoBusy) { event.preventDefault(); return; }
    void handleSubmit(handleSave, () => {
      appToast.error("Check the highlighted personnel account fields.");
    })(event);
  };

  const title = mode === "add"
    ? category === "driver" ? "Add Driver" : category === "staff" ? "Add Staff" : "Add Personnel"
    : mode === "edit"
      ? "Edit Personnel"
      : "View Personnel";
  const HeaderIcon = mode === "add" ? Plus : mode === "edit" ? Pencil : Eye;

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <FormDialogContent width="wide">
        <form
          onSubmit={handleFormSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <FormDialogHeader
            title={title}
            icon={HeaderIcon}
            onClose={handleCancel}
            closeLabel="Close personnel form"
          />

          <ScrollArea className="flex-1 overflow-y-auto">
            <div className="px-6 py-5 space-y-5">
              {personnel && <><div className="flex flex-wrap items-center gap-4">
                <Avatar className="size-16 shrink-0"><AvatarImage src={photoUrl ?? undefined} alt={`${personnel.name}'s profile photo`} /><AvatarFallback>{personnel.name.slice(0, 1)}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-semibold text-foreground">Profile photo</p>
                  {(!isViewMode || !photoUrl) && <p className="text-xs text-muted-foreground">{isViewMode ? "No photo uploaded." : "JPEG, PNG or WebP, up to 5 MB."}</p>}
                </div>
                {!isViewMode && <>
                  <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto sm:justify-end">
                    {photoUrl && <Button type="button" variant="ghost" size="sm" disabled={photoBusy || isSubmitting} onClick={() => void changePhoto(null)}>Remove</Button>}
                    <Button type="button" variant="outline" size="sm" disabled={photoBusy || isSubmitting} onClick={() => photoInput.current?.click()}><Upload size={14} />{photoBusy ? "Updating..." : photoUrl ? "Change photo" : "Upload photo"}</Button>
                  </div>
                  <input ref={photoInput} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" aria-label="Upload profile photo" disabled={photoBusy || isSubmitting} onChange={(event) => { const file = event.target.files?.[0]; if (file) void changePhoto(file); event.target.value = ""; }} />
                </>}
              </div><Separator /></>}
              {errors.root?.message && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex shrink-0 items-center justify-center text-primary">
                    <User size={12} className="text-primary" />
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Personal Information
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                  <div className="relative pb-5">
                    <InputWithLabel
                      id="personnel-first-name"
                      label="First Name"
                      required
                      icon={<User size={13} />}
                      inputFormat="personName"
                      placeholder="e.g. Maria"
                      disabled={isViewMode || isSubmitting}
                      maxLength={80}
                      labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                      inputClassName={isViewMode ? "disabled:opacity-100" : undefined}
                      {...firstNameField}
                      onChange={(event) => {
                        event.target.value = sanitizePersonName(event.target.value);
                        void firstNameField.onChange(event);
                      }}
                    />
                    <FormFieldError message={errors.firstName?.message} />
                  </div>

                  <div className="relative pb-5">
                    <InputWithLabel
                      id="personnel-last-name"
                      label="Last Name"
                      required
                      icon={<User size={13} />}
                      inputFormat="personName"
                      placeholder="e.g. Santos"
                      disabled={isViewMode || isSubmitting}
                      maxLength={80}
                      labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                      inputClassName={isViewMode ? "disabled:opacity-100" : undefined}
                      {...lastNameField}
                      onChange={(event) => {
                        event.target.value = sanitizePersonName(event.target.value);
                        void lastNameField.onChange(event);
                      }}
                    />
                    <FormFieldError message={errors.lastName?.message} />
                  </div>

                  <div className="relative pb-5 sm:col-span-2">
                    <InputWithLabel
                      id="personnel-phone-number"
                      label="Phone Number"
                      required={["staff", "driver"].includes(selectedRole)}
                      icon={<Phone size={13} />}
                      inputFormat="integer"
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="09XX XXX XXXX"
                      disabled={isViewMode || isSubmitting}
                      labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                      inputClassName={isViewMode ? "disabled:opacity-100" : undefined}
                      {...phoneNumberField}
                      onChange={(event) => {
                        event.target.value = sanitizeMobileNumber(event.target.value);
                        void phoneNumberField.onChange(event);
                      }}
                    />
                    <FormFieldError message={errors.phoneNumber?.message} />
                  </div>
                </div>
              </div>

              <Separator className="bg-border" />

              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex shrink-0 items-center justify-center text-primary">
                    <KeyRound size={12} className="text-primary" />
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Login Credentials
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                  <div className="relative pb-5 sm:col-span-2">
                    <InputWithLabel
                      id="personnel-email"
                      label="Email"
                      required
                      icon={<Mail size={13} />}
                      type="email"
                      autoCapitalize="none"
                      autoComplete="email"
                      maxLength={160}
                      placeholder="personnel@jamjade.com"
                      disabled={isViewMode || isSubmitting}
                      labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                      inputClassName={isViewMode ? "disabled:opacity-100" : undefined}
                      {...register("email")}
                    />
                    <FormFieldError message={errors.email?.message} />
                  </div>

                  {!isViewMode && (
                    <>
                      <div className="relative pb-5">
                        <InputWithLabel
                          id="personnel-password"
                          label={mode === "add" ? "Password" : "New Password"}
                          required={mode === "add"}
                          icon={<Lock size={13} />}
                          type="password"
                          autoComplete={mode === "add" ? "new-password" : "off"}
                          maxLength={72}
                          placeholder="Enter password"
                          disabled={isSubmitting}
                          labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                          {...register("password")}
                        />
                        <FormFieldError message={errors.password?.message} />
                        <p className="mt-1 text-xs text-subtle-foreground">At least 8 characters, including 1 uppercase letter and 1 special character.</p>
                      </div>

                      <div className="relative pb-5">
                        <InputWithLabel
                          id="personnel-password-confirmation"
                          label="Confirm Password"
                          required={mode === "add"}
                          icon={<Lock size={13} />}
                          type="password"
                          autoComplete={mode === "add" ? "new-password" : "off"}
                          maxLength={72}
                          placeholder="Confirm password"
                          disabled={isSubmitting}
                          labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                          {...register("passwordConfirmation")}
                        />
                        <FormFieldError
                          message={errors.passwordConfirmation?.message}
                        />
                        <p className="mt-1 text-xs text-subtle-foreground">Make sure both passwords match.</p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <Separator className="bg-border" />

              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex shrink-0 items-center justify-center text-primary">
                    <ShieldCheck size={12} className="text-primary" />
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Account Role and Status
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                  <div className="relative pb-5">
                    <SelectWithLabel
                      id="personnel-role"
                      label="Role"
                      required
                      placeholder="Select role"
                      options={roles.map((role) => ({
                        value: role.name,
                        label: role.label,
                      }))}
                      value={selectedRole}
                      onValueChange={(value) =>
                        setValue("role", value as PersonnelAccountFormValues["role"], {
                          shouldDirty: true,
                          shouldTouch: true,
                          shouldValidate: true,
                        })
                      }
                      disabled={isViewMode || isSubmitting || category === "admin"}
                      labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                      triggerClassName={`text-sm rounded-xl border-border bg-background ${
                        isViewMode ? "disabled:opacity-100" : ""
                      }`}
                    />
                    <FormFieldError message={errors.role?.message} />
                  </div>

                  <div className="relative pb-5">
                    <SelectWithLabel
                      id="personnel-status"
                      label="Status"
                      required
                      placeholder="Select status"
                      options={[
                        { value: "active", label: "Active" },
                        { value: "inactive", label: "Inactive" },
                      ]}
                      value={selectedStatus}
                      onValueChange={(value) =>
                        setValue(
                          "status",
                          value as PersonnelAccountFormValues["status"],
                          {
                            shouldDirty: true,
                            shouldTouch: true,
                            shouldValidate: true,
                          },
                        )
                      }
                      disabled={isViewMode || isSubmitting}
                      labelClassName="text-xs font-semibold tracking-normal normal-case text-muted-foreground"
                      triggerClassName={`text-sm rounded-xl border-border bg-background ${
                        isViewMode ? "disabled:opacity-100" : ""
                      }`}
                    />
                    <FormFieldError message={errors.status?.message} />
                  </div>
                </div>
              </div>
            </div>
          </ScrollArea>

          <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isSubmitting || photoBusy}
                className="border-border text-sm font-medium text-muted-foreground hover:bg-background"
              >
                {isViewMode ? "Close" : "Cancel"}
              </Button>
              {!isViewMode && (
                <Button
                  type="submit"
                  disabled={isSubmitting || photoBusy}
                  className="bg-primary text-sm font-semibold text-primary-foreground shadow-none hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <Save size={14} className="mr-2" />
                  {isSubmitting
                    ? "Saving..."
                    : mode === "add"
                      ? "Save Personnel"
                      : "Update Personnel"}
                </Button>
              )}
          </FormDialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
