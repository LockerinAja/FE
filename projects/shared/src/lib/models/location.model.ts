/**
 * Location DTO from backend API
 */
export interface LocationDto {
  id: string;
  name: string;
  address: string;
  availableBoxCount?: number;
}
