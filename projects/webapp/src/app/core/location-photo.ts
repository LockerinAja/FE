export function getLocationPhoto(locationName: string): string | null {
  return locationName.trim().toLowerCase() === 'campus locker' ? '/binus-photo.jpg' : null;
}
