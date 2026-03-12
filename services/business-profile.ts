import AsyncStorage from '@react-native-async-storage/async-storage';

export type BusinessProfile = {
  companyName: string;
  description: string;
  address: string;
  contact: string;
  document: string;
  email: string;
  instagram: string;
  website: string;
  proposalSignature: string;
  proposalFooter: string;
  logoUri: string;
};

export const BUSINESS_PROFILE_STORAGE_KEY = '@marcenaria_app:business_profile';

export const EMPTY_BUSINESS_PROFILE: BusinessProfile = {
  companyName: '',
  description: '',
  address: '',
  contact: '',
  document: '',
  email: '',
  instagram: '',
  website: '',
  proposalSignature: '',
  proposalFooter: '',
  logoUri: '',
};

export async function loadBusinessProfile() {
  try {
    const raw = await AsyncStorage.getItem(BUSINESS_PROFILE_STORAGE_KEY);
    if (!raw) return EMPTY_BUSINESS_PROFILE;
    return {
      ...EMPTY_BUSINESS_PROFILE,
      ...(JSON.parse(raw) as Partial<BusinessProfile>),
    };
  } catch {
    return EMPTY_BUSINESS_PROFILE;
  }
}
