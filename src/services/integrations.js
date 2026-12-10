import { config } from './config';

export async function sendContact(form) {
  const { serviceId, templateId, publicKey } = config.emailjs;
  if (!serviceId || !templateId || !publicKey) throw new Error('EmailJS chưa được cấu hình.');
  const { default: emailjs } = await import('@emailjs/browser');
  return emailjs.sendForm(serviceId, templateId, form, { publicKey });
}
