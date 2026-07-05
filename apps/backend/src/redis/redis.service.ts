import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Redis as IORedis } from 'ioredis';
import { appConfig } from '../config/env.js';

type RedisClient = InstanceType<typeof IORedis>;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: RedisClient | null = null;

  async onModuleInit(): Promise<void> {
    const config = appConfig();
    this.client = new IORedis(config.redisUrl, { lazyConnect: false });
    await this.client.connect().catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit();
  }

  private get redis(): RedisClient {
    if (this.client === null) {
      throw new Error('Redis client is not initialized');
    }

    return this.client;
  }

  async set(valueKey: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds === undefined) {
      await this.redis.set(valueKey, value);
      return;
    }

    await this.redis.set(valueKey, value, 'EX', ttlSeconds);
  }

  async get(valueKey: string): Promise<string | null> {
    return this.redis.get(valueKey);
  }

  async del(valueKey: string): Promise<number> {
    return this.redis.del(valueKey);
  }

  async sadd(setKey: string, value: string): Promise<number> {
    return this.redis.sadd(setKey, value);
  }

  async smembers(setKey: string): Promise<string[]> {
    return this.redis.smembers(setKey);
  }

  async srem(setKey: string, value: string): Promise<number> {
    return this.redis.srem(setKey, value);
  }

  async publish(channel: string, payload: string): Promise<number> {
    return this.redis.publish(channel, payload);
  }

  /** Incrémente un compteur et pose un TTL uniquement au premier incrément (fenêtre glissante fixe). */
  async incrWithExpiry(key: string, ttlSeconds: number): Promise<number> {
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, ttlSeconds);
    }
    return count;
  }

  createDuplicate(): RedisClient {
    return this.redis.duplicate();
  }
}