import { createApp } from './app.js';
const { JWT_SECRET: secret, JWT_EXPIRES_IN: expiresIn, DB_FILE: dbFile, PORT = 4000 } = process.env;
createApp({ secret, expiresIn, dbFile }).listen(PORT, () => console.log(`http://localhost:${PORT}`));
