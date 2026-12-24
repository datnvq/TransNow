// File WebM tối thiểu, tự dựng: đủ cho bộ cắt đọc mốc giờ.
const size = (n) => [0x10 | (n >>> 24), (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const el = (id, body) => [...id, ...size(body.length), ...body];
const head = ({ scale = [0x0f, 0x42, 0x40], tag = 1 } = {}) => new Uint8Array([
  ...el([0x1a, 0x45, 0xdf, 0xa3], [tag]),
  0x18, 0x53, 0x80, 0x67, ...size(9999999), // Segment: độ dài của cả file
  ...el([0x15, 0x49, 0xa9, 0x66], el([0x2a, 0xd7, 0xb1], scale)),
  ...el([0x16, 0x54, 0xae, 0x6b], [1, 2, 3]),
]);
// Mỗi khối 20 ms.
const cluster = (atMs, ms, fill = 7) => {
  const blocks = [];
  for (let t = 0; t < ms; t += 20) blocks.push(...el([0xa3], [0x81, t >> 8, t & 255, 0x80, fill]));
  return new Uint8Array(el([0x1f, 0x43, 0xb6, 0x75], [...el([0xe7], [(atMs >>> 16) & 255, (atMs >>> 8) & 255, atMs & 255]), ...blocks]));
};
const openCluster = () => new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x01, 255, 255, 255, 255, 255, 255, 255, 0xe7, 0x81, 0]);
const join = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));
module.exports = { head, cluster, openCluster, join };
