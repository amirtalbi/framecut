import { LoggerService, LogLevel } from '@nestjs/common';

interface LogLine {
  level: LogLevel;
  message: string;
  context?: string | undefined;
  timestamp: string;
  trace?: string | undefined;
}

function write(line: LogLine): void {
  const target = line.level === 'error' ? process.stderr : process.stdout;
  target.write(`${JSON.stringify(line)}\n`);
}

/**
 * Logger JSON structuré, sans dépendance externe.
 * Une ligne = un objet JSON valide, exploitable par n'importe quel agrégateur
 * de logs (Loki, CloudWatch, Datadog, etc.) sans parsing regex fragile.
 */
export class JsonLogger implements LoggerService {
  log(message: string, context?: string): void {
    write({ level: 'log', message, context, timestamp: new Date().toISOString() });
  }

  error(message: string, trace?: string, context?: string): void {
    write({ level: 'error', message, context, trace, timestamp: new Date().toISOString() });
  }

  warn(message: string, context?: string): void {
    write({ level: 'warn', message, context, timestamp: new Date().toISOString() });
  }

  debug(message: string, context?: string): void {
    write({ level: 'debug', message, context, timestamp: new Date().toISOString() });
  }

  verbose(message: string, context?: string): void {
    write({ level: 'verbose', message, context, timestamp: new Date().toISOString() });
  }
}
