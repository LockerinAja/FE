import { BoxStatus, PartnerOverview, PartnerStreamEvent, ReadingEvent } from './partner-api.service';

interface BoxEventData {
  boxId?: string;
  locationId?: string;
  status?: string;
}

const BOX_STATUSES: BoxStatus[] = ['AVAILABLE', 'BOOKED', 'IN_USE', 'OFFLINE', 'DEACTIVATED', 'MAINTENANCE'];

export function applyPartnerEventToOverview(overview: PartnerOverview, event: PartnerStreamEvent): PartnerOverview {
  const data = event.data as BoxEventData | null | undefined;
  if (!data?.boxId || !data.locationId) return overview;

  if (event.type === 'reading') {
    const reading = event.data as ReadingEvent;
    return {
      locations: overview.locations.map((location) => location.id !== reading.locationId ? location : {
        ...location,
        boxes: location.boxes.map((box) => box.id === reading.boxId ? { ...box, reading } : box),
      }),
    };
  }

  if (event.type === 'box_status' && data.status && BOX_STATUSES.includes(data.status as BoxStatus)) {
    return {
      locations: overview.locations.map((location) => location.id !== data.locationId ? location : {
        ...location,
        boxes: location.boxes.map((box) => box.id === data.boxId ? { ...box, status: data.status as BoxStatus } : box),
      }),
    };
  }

  return overview;
}
