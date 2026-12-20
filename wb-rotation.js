// Always render from the unrotated display source, never from a previous rotation.
async function rotationDisplay(baseBlob, degrees) {
  if (!Number.isFinite(degrees) || Math.abs(degrees) > 180) throw Error('角度须在 −180° 到 180° 之间');
  const image = await createImageBitmap(baseBlob);
  try {
    const a = degrees * Math.PI / 180, cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a));
    const w = Math.ceil(image.width * cos + image.height * sin - 1e-9);
    const h = Math.ceil(image.width * sin + image.height * cos - 1e-9);
    if (w * h > 160e6) throw Error('旋转后画布过大，请使用较小的原图');
    if (degrees === 0) return {blob: baseBlob, w, h};
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    try {
      const g = canvas.getContext('2d');
      if (!g) throw Error('无法创建旋转画布');
      g.translate(w / 2, h / 2); g.rotate(a);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(image, -image.width / 2, -image.height / 2);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('无法生成旋转预览');
      return {blob, w, h};
    } finally { canvas.width = canvas.height = 1; }
  } finally { image.close(); }
}

function syncRotationUI() {
  const p = current(), angle = p?.rotation || 0;
  $('rotationAngle').value = $('rotationSlider').value = angle;
  for (const id of ['rotationAngle', 'rotationSlider', 'rotateLeft', 'rotateRight', 'resetRotation']) $(id).disabled = !p || projectBusy;
  $('rotationGrid').hidden = !$('rotationGuides').checked;
  $('rotationStatus').textContent = p ? `当前校正 ${angle}°。改变角度会重置自由选框；固定选框保留尺寸并居中。请核对裁剪范围及泳道标注。原图保留，参考线不导出。` : '先导入全膜，再调平和裁剪。原图始终保留。';
}

async function applyRotation(degrees) {
  const p = current();
  if (!p || projectBusy) return;
  if (!Number.isFinite(degrees) || Math.abs(degrees) > 180) { note('角度须在 −180° 到 180° 之间'); syncRotationUI(); return; }
  degrees = Math.round(degrees * 10) / 10;
  if (degrees === (p.rotation || 0)) { syncRotationUI(); return; }
  saveFields(); drag = null; setBusy(true);
  try {
    const baseBlob = p.baseBlob || p.blob;
    const next = await rotationDisplay(baseBlob, degrees);
    const crop = fixed.enabled ? fixedCrop(next, fixed.w, fixed.h, (next.w-fixed.w)/2, (next.h-fixed.h)/2) : {x:0,y:0,w:next.w,h:next.h};
    if (!crop) throw Error('旋转后画布小于固定选框；请先缩小选框或切换自由模式');
    const url = URL.createObjectURL(next.blob);
    URL.revokeObjectURL(p.url);
    Object.assign(p, next, {baseBlob, rotation:degrees, url, mime:next.blob.type, crop});
    syncFields(); syncCrop();
  } catch (e) { note('旋转失败：' + e.message); }
  finally { setBusy(false); }
}

window.addEventListener('DOMContentLoaded', () => {
  $('rotationAngle').onchange = () => applyRotation($('rotationAngle').value === '' ? NaN : Number($('rotationAngle').value));
  $('rotationSlider').oninput = () => { $('rotationAngle').value = $('rotationSlider').value; };
  $('rotationSlider').onchange = () => applyRotation(Number($('rotationSlider').value));
  $('rotateLeft').onclick = () => applyRotation((current()?.rotation || 0) - .1);
  $('rotateRight').onclick = () => applyRotation((current()?.rotation || 0) + .1);
  $('resetRotation').onclick = () => applyRotation(0);
  $('rotationGuides').onchange = () => { $('rotationGrid').hidden = !$('rotationGuides').checked; };
  syncRotationUI();
});
