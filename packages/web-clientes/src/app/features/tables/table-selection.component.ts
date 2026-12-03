import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { TableService } from '../../core/services/table.service';
import { RestaurantService } from '../../core/services/restaurant.service';
import { DiningSessionStore } from '../../core/store/dining-session.store';
import { Table } from '../../core/models/table.model';
import { Restaurant } from '../../core/models/restaurant.model';

type SelectionMode = 'free' | 'reservation';

@Component({
  selector: 'app-table-selection',
  standalone: true,
  imports: [RouterLink, LucideAngularModule],
  templateUrl: './table-selection.component.html',
  styleUrl: './table-selection.component.css',
})
export class TableSelectionComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tableService = inject(TableService);
  private readonly restaurantService = inject(RestaurantService);
  private readonly diningSession = inject(DiningSessionStore);

  readonly restaurant = signal<Restaurant | null>(null);
  readonly mode = signal<SelectionMode>('reservation');
  readonly partySize = signal('1');
  readonly tables = signal<Table[]>([]);
  readonly searchedSize = signal<number | null>(null);
  readonly loading = signal(false);
  readonly partySizeError = signal<string | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly occupyError = signal<string | null>(null);
  readonly occupying = signal(false);
  readonly selectedTableId = signal<string | null>(null);
  readonly reservationCode = signal('');
  readonly redeeming = signal(false);
  readonly redeemError = signal<string | null>(null);

  readonly needsNewSearch = computed(() => {
    const searched = this.searchedSize();
    if (searched === null) return false;
    const current = Number(this.partySize());
    return !Number.isInteger(current) || current !== searched;
  });

  readonly availableTables = computed(
    () => this.tables().filter((table) => table.status === 'libre').length,
  );

  readonly selectedTable = computed(
    () => this.tables().find((table) => table.id === this.selectedTableId()) ?? null,
  );

  private restaurantId!: string;

  ngOnInit(): void {
    this.restaurantId = this.route.snapshot.paramMap.get('id')!;
    this.restaurantService.getById(this.restaurantId).subscribe({
      next: (restaurant) => this.restaurant.set(restaurant),
      error: () => {},
    });
    this.loadTables(Number(this.partySize()));
  }

  setMode(mode: SelectionMode): void {
    if (this.mode() === mode) return;
    this.mode.set(mode);
    this.selectedTableId.set(null);
    this.partySizeError.set(null);
    this.occupyError.set(null);
    this.redeemError.set(null);
  }

  onPartySizeInput(event: Event): void {
    this.partySize.set((event.target as HTMLInputElement).value);
    this.partySizeError.set(null);
    if (this.needsNewSearch()) {
      this.selectedTableId.set(null);
    }
  }

  onReservationCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value
      .toUpperCase()
      .replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g, '')
      .slice(0, 4);
    input.value = value;
    this.reservationCode.set(value);
    this.redeemError.set(null);
  }

  buscarMesas(): void {
    const size = Number(this.partySize());
    if (!Number.isInteger(size) || size < 1) {
      this.partySizeError.set('Introduce un número de comensales válido (entero, mínimo 1)');
      return;
    }
    this.partySizeError.set(null);
    this.occupyError.set(null);
    this.loadTables(size);
  }

  selectTable(table: Table): void {
    if (table.status !== 'libre') return;
    this.selectedTableId.set(table.id);
    this.occupyError.set(null);
  }

  continuar(): void {
    const size = this.searchedSize();
    const table = this.selectedTable();
    if (size === null || !table || this.needsNewSearch()) return;

    this.occupying.set(true);
    this.occupyError.set(null);

    this.tableService.occupy(this.restaurantId, table.id, size).subscribe({
      next: (occupied) => {
        this.diningSession.select(occupied, size);
        this.router.navigate(['/restaurants', this.restaurantId, 'menu']);
      },
      error: () => {
        this.occupying.set(false);
        this.occupyError.set(
          'La mesa que has elegido ya no está disponible o no tiene aforo suficiente. Hemos actualizado el listado: elige otra mesa.',
        );
        this.loadTables(size);
      },
    });
  }

  canjearReserva(): void {
    const size = Number(this.partySize());
    if (!Number.isInteger(size) || size < 1) {
      this.partySizeError.set(
        'Introduce un número de comensales válido en la pestaña de mesas libres.',
      );
      return;
    }

    const code = this.reservationCode().trim().toUpperCase();
    if (code.length !== 4) {
      this.redeemError.set('Introduce un código de reserva válido de 4 caracteres.');
      return;
    }

    this.partySizeError.set(null);
    this.redeemError.set(null);
    this.occupyError.set(null);
    this.redeeming.set(true);

    this.tableService.redeemReservation(this.restaurantId, code, size).subscribe({
      next: (table) => {
        this.diningSession.select(table, size);
        this.router.navigate(['/restaurants', this.restaurantId, 'menu']);
      },
      error: (err) => {
        this.redeeming.set(false);
        if (err?.status === 422) {
          this.redeemError.set(
            'La mesa reservada no tiene aforo suficiente para ese número de comensales.',
          );
        } else if (err?.status === 429) {
          this.redeemError.set('Demasiados intentos. Espera un momento y vuelve a probar.');
        } else {
          this.redeemError.set('El código no es válido o la reserva ya no está disponible.');
        }
        this.loadTables(size);
      },
    });
  }

  topChairs(capacity: number): number[] {
    return Array.from({ length: Math.ceil(capacity / 2) });
  }

  bottomChairs(capacity: number): number[] {
    return Array.from({ length: Math.floor(capacity / 2) });
  }

  tableWidth(capacity: number): number {
    const compactWidths: Record<number, number> = { 1: 56, 2: 76, 3: 92, 4: 108 };
    return compactWidths[capacity] ?? Math.min(188, 28 + capacity * 20);
  }

  statusLabel(table: Table): string {
    if (this.selectedTableId() === table.id) return 'Tu mesa';
    return table.status.charAt(0).toUpperCase() + table.status.slice(1);
  }

  private loadTables(size: number): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.tableService.getAvailable(this.restaurantId, size).subscribe({
      next: (tables) => {
        this.tables.set(tables);
        this.searchedSize.set(size);
        this.selectedTableId.set(null);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('Error al cargar las mesas. Inténtalo de nuevo.');
        this.loading.set(false);
      },
    });
  }
}
