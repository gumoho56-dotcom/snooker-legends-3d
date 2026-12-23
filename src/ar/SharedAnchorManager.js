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
    });
    if (!response.ok) {
      this.onStatus(response.error ?? 'ไม่สามารถเผยแพร่จุดยึด');
      return response;
    }
    this.onStatus('เผยแพร่ข้อมูลจุดยึดแล้ว');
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
      response.anchor.provider === 'webxr-local'
        ? 'อุปกรณ์นี้ยังไม่รองรับ Shared AR Anchor ข้ามอุปกรณ์'
        : 'พบข้อมูลจุดยึดร่วม',
    );
    return response;
  }
}
