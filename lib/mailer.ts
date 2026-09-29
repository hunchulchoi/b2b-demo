// 메일 발송 인터페이스 — 데모는 ConsoleMailer(메모리 기록), 운영은 SMTP/SES 어댑터
export interface MailMessage {
  to: string;
  subject: string;
  body: string;
}

export interface Mailer {
  send(msg: MailMessage): Promise<void>;
}

export class ConsoleMailer implements Mailer {
  sent: MailMessage[] = [];
  async send(msg: MailMessage) {
    this.sent.push(msg);
  }
}
