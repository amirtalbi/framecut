import { Injectable } from '@nestjs/common';
import { Client } from 'minio';
import { appConfig } from '../config/env.js';

@Injectable()
export class StorageService {
  private readonly client: Client;
  private readonly bucket: string;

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

  async ensureBucket(): Promise<void> {
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket, 'eu-west-1');
    }
  }

  async getUploadUrl(objectKey: string, expirySeconds = 900): Promise<string> {
    await this.ensureBucket();
    return this.client.presignedPutObject(this.bucket, objectKey, expirySeconds);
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

  async uploadFile(objectKey: string, filePath: string, contentType?: string): Promise<void> {
    await this.ensureBucket();
    await this.client.fPutObject(this.bucket, objectKey, filePath, {
      'Content-Type': contentType ?? 'application/octet-stream',
    });
  }
}