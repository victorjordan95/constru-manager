import 'dotenv/config';
import app from './app';
import { env } from './config/env';
import { startWhatsappSync } from './features/whatsapp/whatsapp.sync';
import { parseConnections } from './features/whatsapp/whatsapp.rules';
import { startTrialEmailsJob } from './features/trial-emails/trial-emails.service';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

parseConnections(env.WHATSAPP_DASH_CONNECTIONS);
const stopWhatsappSync = startWhatsappSync();
const stopTrialEmails = startTrialEmailsJob();
const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} in ${env.NODE_ENV} mode`);
});
process.once('SIGTERM', () => { stopWhatsappSync(); stopTrialEmails(); server.close(); });
process.once('SIGINT', () => { stopWhatsappSync(); stopTrialEmails(); server.close(); });
