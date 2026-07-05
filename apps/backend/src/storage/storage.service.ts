import { Injectable, OnModuleInit } from '@nestjs/common';
import { Client, CopyDestinationOptions, CopySourceOptions, PostPolicy } from 'minio';
import { appConfig } from '../config/env.js';

export interface UploadForm {
  uploadUrl: string;
  fields: Record<string, string>;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024;
export const MIN_CHUNK_SIZE_BYTES = 5 * 1024 * 1024; // minimum S3/MinIO compose part size

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly client: Client;
  private readonly bucket: string;
  private bucketReady = false;

  constructor() {
    const config = appConfig();
    this.client = new Client({
      endPoint: config.minioEndpoint,
      port: config.minioPort,
      useSSL: config.minioUseSsl,
      accessKey: config.minioAccessKey,
      secretKey: config.minioSecretKey,
    });
    this.bucket = config.minioBucket;
  }

  async onModuleInit(): Promise<void> {
    await this.ensureBucket();
  }

  async ensureBucket(): Promise<void> {
    if (this.bucketReady) {
      return;
    }

    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket, 'eu-west-1');
    }

    this.bucketReady = true;
  }

  async getUploadForm(objectKey: string, contentTypePrefix = 'video/', expirySeconds = 900): Promise<UploadForm> {
    await this.ensureBucket();
    const policy: PostPolicy = this.client.newPostPolicy();
    policy.setBucket(this.bucket);
    policy.setKey(objectKey);
    policy.setExpires(new Date(Date.now() + expirySeconds * 1000));
    policy.setContentLengthRange(1, MAX_UPLOAD_BYTES);
    policy.setContentTypeStartsWith(contentTypePrefix);

    const result = await this.client.presignedPostPolicy(policy);
    return {
      uploadUrl: result.postURL,
      fields: Object.fromEntries(
        Object.entries(result.formData).map(([key, value]) => [key, String(value)]),
      ),
    };
  }

  async getDownloadUrl(objectKey: string, expirySeconds = 900): Promise<string> {
    await this.ensureBucket();
    return this.client.presignedGetObject(this.bucket, objectKey, expirySeconds);
  }

  async deleteObject(objectKey: string): Promise<void> {
    await this.client.removeObject(this.bucket, objectKey);
  }

  async objectExists(objectKey: string): Promise<boolean> {
    try {
      await this.client.statObject(this.bucket, objectKey);
      return true;
    } catch {
      return false;
    }
  }

  async statObject(objectKey: string) {
    await this.ensureBucket();
    return this.client.statObject(this.bucket, objectKey);
  }

  async uploadFile(objectKey: string, filePath: string, contentType?: string): Promise<void> {
    await this.ensureBucket();
    await this.client.fPutObject(this.bucket, objectKey, filePath, {
      'Content-Type': contentType ?? 'application/octet-stream',
    });
  }

  partKey(objectKey: string, index: number): string {
    return `${objectKey}.part.${String(index).padStart(6, '0')}`;
  }

  async uploadPart(objectKey: string, index: number, body: Buffer, contentType: string): Promise<void> {
    await this.ensureBucket();
    await this.client.putObject(this.bucket, this.partKey(objectKey, index), body, body.length, {
      'Content-Type': contentType,
    });
  }

  async partExists(objectKey: string, index: number): Promise<boolean> {
    return this.objectExists(this.partKey(objectKey, index));
  }

  async composeParts(objectKey: string, totalChunks: number, contentType: string): Promise<void> {
    await this.ensureBucket();
    const sources = Array.from(
      { length: totalChunks },
      (_unused, index) =>
        new CopySourceOptions({ Bucket: this.bucket, Object: this.partKey(objectKey, index) }),
    );
    const destination = new CopyDestinationOptions({
      Bucket: this.bucket,
      Object: objectKey,
      Headers: { 'Content-Type': contentType },
    });
    await this.client.composeObject(destination, sources);
  }

  async removeParts(objectKey: string, totalChunks: number): Promise<void> {
    await Promise.all(
      Array.from({ length: totalChunks }, async (_unused, index) => {
        await this.client.removeObject(this.bucket, this.partKey(objectKey, index)).catch(() => undefined);
      }),
    );
  }
}