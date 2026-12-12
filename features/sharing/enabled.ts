export const sharingEnabled = process.env.NEXT_PUBLIC_ANNUAL_SHARING === '1' ||
  (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SHARING_EMULATOR === '1')
