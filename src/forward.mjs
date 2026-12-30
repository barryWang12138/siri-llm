/** 离线审阅：拒绝重新发送任何原始请求。 */
export async function forward() { throw new Error("Security review branch: forwarding disabled"); }
