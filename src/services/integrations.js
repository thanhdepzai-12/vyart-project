import { apiRequest } from './apiClient';

export async function sendContact(form) {
  const data = form instanceof FormData ? form : new FormData(form);
  return apiRequest('/contact', {
    method: 'POST',
    body: {
      from_name: String(data.get('from_name') || '').trim(),
      reply_to: String(data.get('reply_to') || '').trim(),
      phone_number: String(data.get('phone_number') || '').trim(),
      subject: String(data.get('subject') || '').trim(),
      message: String(data.get('message') || '').trim(),
    },
  });
}
