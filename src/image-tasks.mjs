/** 禁用异步图像任务及任务记录，避免额外请求和保留任务标识。 */
export function imageTasks() { return []; }
export const pendingText = "审阅模式已关闭绘图功能。";
export const isImageQuery = () => false;
export async function runImageTask() { throw new Error("Security review branch: image tasks disabled"); }
