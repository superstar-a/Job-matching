import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * S3-compatible Object Storage client targeting local RustFS (:9000).
 * In isolated test mode without a running RustFS container, falls back cleanly to memory.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly isTestMode: boolean;
  private readonly memoryStore = new Map<string, Buffer>();
  private bucketVerified = false;

  constructor(private readonly configService: ConfigService) {
    this.isTestMode = this.configService.get<string>('NODE_ENV') === 'test';
    this.bucket = this.configService.get<string>('STORAGE_BUCKET_CVS', 'job-matching-cvs');
    this.s3 = new S3Client({
      region: 'us-east-1',
      endpoint: this.configService.get<string>('STORAGE_ENDPOINT', 'http://localhost:9000'),
      forcePathStyle: true,
      credentials: {
        accessKeyId: this.configService.get<string>('STORAGE_ACCESS_KEY', 'rustfsadmin'),
        secretAccessKey: this.configService.get<string>('STORAGE_SECRET_KEY', 'rustfs_local_secret'),
      },
    });
  }

  async uploadObject(key: string, body: Buffer, contentType: string): Promise<void> {
    if (this.isTestMode) {
      this.memoryStore.set(key, Buffer.from(body));
      return;
    }

    await this.ensureBucketExists();
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async downloadObject(key: string): Promise<Buffer> {
    if (this.isTestMode) {
      const data = this.memoryStore.get(key);
      if (!data) {
        throw new Error(`Object not found in test memory storage: ${key}`);
      }
      return data;
    }

    const res = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) {
      throw new Error(`Empty object body for key: ${key}`);
    }
    return Buffer.from(bytes);
  }

  async deleteObject(key: string): Promise<void> {
    if (this.isTestMode) {
      this.memoryStore.delete(key);
      return;
    }

    try {
      await this.s3.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
    } catch (err) {
      this.logger.warn(`Could not delete object ${key}: ${(err as Error).message}`);
    }
  }

  private async ensureBucketExists(): Promise<void> {
    if (this.bucketVerified) return;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketVerified = true;
    } catch {
      await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.bucketVerified = true;
      this.logger.log(`Created RustFS bucket "${this.bucket}"`);
    }
  }
}
