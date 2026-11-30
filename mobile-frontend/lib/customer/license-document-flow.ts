import { completeLicenseOcrFieldsSchema, type LicenseOcrFields } from '@/validation/profile/license-ocr';

export type LicenseCaptureState = {
  step: 'front' | 'back' | 'review';
  front: string;
  back: string;
  fields: LicenseOcrFields | null;
};

export const emptyLicenseCapture: LicenseCaptureState = { step: 'front', front: '', back: '', fields: null };
export type LicenseCaptureAction =
  | { type: 'frontAccepted'; uri: string; fields: LicenseOcrFields }
  | { type: 'backAccepted'; uri: string }
  | { type: 'showFront' | 'showBack' | 'invalidateFront' | 'invalidateBack' };

export function licenseCaptureReducer(state: LicenseCaptureState, action: LicenseCaptureAction): LicenseCaptureState {
  switch (action.type) {
    case 'frontAccepted':
      if (!action.uri || !completeLicenseOcrFieldsSchema.safeParse(action.fields).success) return state;
      return { ...state, front: action.uri, fields: action.fields, step: 'back' };
    case 'backAccepted':
      if (!state.front || !state.fields || !action.uri) return state;
      return { ...state, back: action.uri, step: 'review' };
    case 'showFront': return { ...state, step: 'front' };
    case 'showBack': return { ...state, step: state.front && state.fields ? 'back' : 'front' };
    case 'invalidateFront': return { ...state, fields: null, step: 'front' };
    case 'invalidateBack': return { ...state, back: '', step: 'back' };
  }
}

export function canSubmitLicense(state: LicenseCaptureState) {
  return state.step === 'review' && Boolean(state.front && state.back && state.fields);
}
