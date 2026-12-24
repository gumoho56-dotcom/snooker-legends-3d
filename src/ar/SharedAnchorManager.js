export class SharedAnchorManager {
  constructor({ socketClient, onStatus }) {
    this.socketClient = socketClient;
    this.onStatus = onStatus ?? (() => {});
  }

  async publish(anchor) {
    this.onStatus('กำลังเผยแพร่จุดยึด...');
    const response = await this.socketClient.publishAnchor({
      provider: anchor.provider ?? 'webxr-local',
      identifier: anchor.identifier,
      status: anchor.status ?? 'created',
      position: anchor.position ?? null,
      rotation: anchor.rotation ?? null,
      scale: anchor.scale ?? null,
      shared: anchor.shared ?? false,
      persistent: anchor.persistent ?? false,
      tableScale: anchor.tableScale ?? null,
      tableHeight: anchor.tableHeight ?? null,
      tableDimensions: anchor.tableDimensions ?? null,
      locked: anchor.locked ?? false,
    });
    if (!response.ok) {
      this.onStatus(response.error ?? 'ไม่สามารถเผยแพร่จุดยึด');
      return response;
    }
    this.onStatus(
      anchor.shared
        ? 'เผยแพร่ข้อมูลจุดยึดร่วมแล้ว'
        : 'วางโต๊ะบนอุปกรณ์นี้ได้ แต่ยังไม่มี Shared Anchor ข้ามอุปกรณ์',
    );
    return response;
  }

  async resolve() {
    this.onStatus('กำลังค้นหาจุดยึดร่วม...');
    const response = await this.socketClient.resolveAnchor();
    if (!response.ok) {
      this.onStatus(response.error ?? 'ยังไม่มีจุดยึดร่วม');
      return response;
    }
    this.onStatus(
      response.anchor.shared
        ? 'พบข้อมูลจุดยึดร่วม'
        : 'อุปกรณ์นี้ยังไม่รองรับ Shared AR Anchor ข้ามอุปกรณ์ · ใช้โหมด 3D',
    );
    return response;
  }
}
