export const STORAGE_PORT = Symbol('STORAGE_PORT');

export interface CreatePresignedUploadInput {
  userId: string;
  checkinId: string;
  mimeType: string;
  sizeBytes: number;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  storageKey: string;
  expiresAt: string;
}

export interface SaveUploadedObjectInput {
  token: string;
  contentType: string;
  body: Buffer;
}

export interface SaveUploadedObjectResult {
  storageKey: string;
  sizeBytes: number;
  mimeType: string;
}

export interface ReadUploadedObjectResult {
  body: Buffer;
  mimeType: string;
}

export interface IStoragePort {
  createPresignedUpload(input: CreatePresignedUploadInput): Promise<PresignedUploadResult>;
  saveUploadedObject(input: SaveUploadedObjectInput): Promise<SaveUploadedObjectResult>;
  exists(storageKey: string): Promise<boolean>;
  readObject(storageKey: string): Promise<ReadUploadedObjectResult>;
}
