/** 审阅分支不会读取余额、生成密钥指纹或查询额外服务。 */
export const supportsBalance = () => false;
export function cachedBalance() { return undefined; }
export async function getBalance() { return undefined; }
