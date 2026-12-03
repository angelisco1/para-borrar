import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '@resttek/web-shared';
import { Table } from '../models/table.model';

@Injectable({ providedIn: 'root' })
export class TableService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  getAvailable(restaurantId: string, minCapacity: number): Observable<Table[]> {
    return this.http.get<Table[]>(`${this.apiUrl}/public/restaurants/${restaurantId}/tables`, {
      params: { minCapacity },
    });
  }

  occupy(restaurantId: string, tableId: string, partySize: number): Observable<Table> {
    return this.http.post<Table>(
      `${this.apiUrl}/restaurants/${restaurantId}/tables/${tableId}/occupy`,
      {
        partySize,
      },
    );
  }

  redeemReservation(restaurantId: string, code: string, partySize: number): Observable<Table> {
    return this.http.post<Table>(`${this.apiUrl}/restaurants/${restaurantId}/tables/redeem`, {
      code,
      partySize,
    });
  }
}
