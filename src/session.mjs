/** 审阅分支：不读取、缓存或保留任何历史问答或照片。 */
export const KEEP_MS = 0;
export const KEEP_SESSIONS = 0;
export const KEEP_MESSAGES = 0;
export const KEEP_CHARS = 0;
export const KEEP_PHOTO_CHARS = 0;
export function recallConversation() { return []; }
export function rememberConversation() { return false; }
