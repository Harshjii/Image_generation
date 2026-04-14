export type Category = 'Actor' | 'Cricketer' | 'Influencer';

export interface CelebrityTemplate {
  id: string;
  name: string;
  category: Category;
  imageUrl: string;
  poseDescription?: string;
}

export interface MergedImage {
  id: string;
  userId: string;
  celebrityId: string;
  originalUserImageUrl: string;
  mergedImageUrl: string;
  createdAt: any; // Firestore Timestamp
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}
