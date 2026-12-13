export async function compressDeliveryImage(file: File): Promise<string> {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
    throw new Error('Selecciona una fotografía JPG, PNG o WEBP.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('No se pudo leer la fotografía.'));
      element.src = objectUrl;
    });
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la fotografía.');
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let blob: Blob | null = null;
    let quality = 0.78;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= 1100000) break;
      quality -= 0.12;
    }
    if (!blob || blob.size > 1100000) throw new Error('La fotografía sigue siendo muy pesada. Toma otra con menor resolución.');
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('No se pudo preparar la fotografía.'));
      reader.onerror = () => reject(new Error('No se pudo leer la fotografía.'));
      reader.readAsDataURL(blob);
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadDeliveryEvidence(
  assignmentId: string,
  evidenceType: string,
  file: File,
  note?: string,
): Promise<void> {
  const imageData = await compressDeliveryImage(file);
  const response = await fetch('/api/delivery/assignments/' + assignmentId + '/evidence', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ evidenceType, imageData, fileName: file.name, note }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo guardar la evidencia.');
}
