import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Inicializa firebase-admin una sola vez por proceso. Lee credenciales desde:
 *   1. FIREBASE_SERVICE_ACCOUNT_JSON  → JSON inline (escapeable, ideal para Railway/Heroku)
 *   2. FIREBASE_SERVICE_ACCOUNT_BASE64 → mismo JSON pero base64 (sin problemas de comillas)
 *   3. FIREBASE_SERVICE_ACCOUNT_PATH  → ruta absoluta o relativa al archivo JSON
 *   4. GOOGLE_APPLICATION_CREDENTIALS → estándar de Google Cloud
 *
 * Si ninguna está definida, el provider queda en estado disabled y los envíos
 * a FCM se reportarán como `firebase-admin no inicializado` sin reventar el server.
 */
@Injectable()
export class FirebaseAdminProvider implements OnModuleInit {
  private readonly logger = new Logger(FirebaseAdminProvider.name);
  private app: admin.app.App | null = null;
  private initError: string | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    if (admin.apps.length > 0) {
      this.app = admin.app();
      return;
    }
    try {
      const credential = this.resolveCredential();
      if (!credential) {
        this.initError =
          'sin credenciales: define FIREBASE_SERVICE_ACCOUNT_JSON/BASE64/PATH o GOOGLE_APPLICATION_CREDENTIALS';
        this.logger.warn(this.initError + ' — push deshabilitado');
        return;
      }
      this.app = admin.initializeApp({ credential });
      this.logger.log('firebase-admin inicializado');
    } catch (err) {
      this.initError = (err as Error).message;
      this.logger.error(`firebase-admin falló al iniciar: ${this.initError}`);
    }
  }

  messaging(): admin.messaging.Messaging | null {
    return this.app ? admin.messaging(this.app) : null;
  }

  isEnabled(): boolean {
    return this.app !== null;
  }

  getInitError(): string | null {
    return this.initError;
  }

  private resolveCredential(): admin.credential.Credential | null {
    const inlineJson = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_JSON');
    if (inlineJson) {
      return admin.credential.cert(JSON.parse(inlineJson));
    }
    const base64 = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_BASE64');
    if (base64) {
      const decoded = Buffer.from(base64, 'base64').toString('utf-8');
      return admin.credential.cert(JSON.parse(decoded));
    }
    const filePath = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH');
    if (filePath) {
      const abs = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
      if (!fs.existsSync(abs)) {
        throw new Error(`FIREBASE_SERVICE_ACCOUNT_PATH no existe: ${abs}`);
      }
      const json = JSON.parse(fs.readFileSync(abs, 'utf-8'));
      return admin.credential.cert(json);
    }
    if (this.config.get<string>('GOOGLE_APPLICATION_CREDENTIALS')) {
      return admin.credential.applicationDefault();
    }
    return null;
  }
}
