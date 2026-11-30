/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const test = require('node:test');
const { NotificationService } = require('../dist/notifications/notification.service');

test('provider sends fail closed when transactional email is not configured', async () => {
  const service = new NotificationService({ get: () => undefined });
  await assert.rejects(
    service.sendEmail({ to: 'person@example.invalid', subject: 'Test', text: 'Test', idempotencyKey: 'test-1' }),
    /Transactional email delivery is not configured/,
  );
});

test('provider sends fail closed when messaging settings are not configured', async () => {
  const service = new NotificationService({ get: () => undefined });
  await assert.rejects(
    service.sendText({ to: '+15551234567', body: 'Test', channel: 'sms' }),
    /SMS delivery is not configured/,
  );
  await assert.rejects(
    service.sendText({ to: '+15551234567', body: 'Test', channel: 'whatsapp' }),
    /WhatsApp delivery is not configured/,
  );
});

test('WhatsApp dispatch uses the approved Twilio Content template', async () => {
  const originalFetch = global.fetch;
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ sid: 'SM-test' }) };
  };
  try {
    const config = new Map([
      ['TWILIO_ACCOUNT_SID', 'AC-test'],
      ['TWILIO_AUTH_TOKEN', 'auth-test'],
      ['TWILIO_WHATSAPP_FROM', '+15551234567'],
      ['TWILIO_WHATSAPP_CONTENT_SID', 'HX-test'],
    ]);
    const service = new NotificationService({ get: (name) => config.get(name) });
    assert.equal(await service.sendText({ to: '+15557654321', body: 'Church announcement', channel: 'whatsapp' }), 'SM-test');
    assert.match(request.url, /AC-test\/Messages\.json$/);
    const form = new URLSearchParams(request.options.body);
    assert.equal(form.get('ContentSid'), 'HX-test');
    assert.equal(form.get('ContentVariables'), '{"1":"Church announcement"}');
    assert.equal(form.has('Body'), false);
  } finally {
    global.fetch = originalFetch;
  }
});
