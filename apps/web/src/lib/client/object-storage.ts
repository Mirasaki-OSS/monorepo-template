import {
  AVATAR_PROFILE_NAME,
  defaultStorageBaseUrl,
} from '@md-oss/object-storage';
import { createObjectStorageClient } from '@md-oss/object-storage/client';
import { clientEnv } from './env';

export const avatarStorage = createObjectStorageClient({
  baseUrl: defaultStorageBaseUrl(clientEnv.NEXT_PUBLIC_API_URL),
  profile: AVATAR_PROFILE_NAME,
});
