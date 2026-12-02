import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TableController } from './table.controller.js'
import type { TableService } from '@services/table.service.js'
import type { Table } from '@models/table.model.js'
import { TableNotFoundError, TableNotAvailableError, InvalidTableStatusError } from '@errors/DomainErrors.js'

const baseTable: Table = {
    id: 't1',
    restaurantId: 'rest-1',
    number: 5,
    description: 'Mesa junto a la ventana',
    capacity: 4,
    status: 'libre',
    reservedAt: null,
    reservedFor: null,
    reservationCode: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z'
}

const buildRes = (): any => {
    const res: any = {}
    res.status = vi.fn().mockReturnValue(res)
    res.json = vi.fn().mockReturnValue(res)
    res.send = vi.fn().mockReturnValue(res)
    return res
}

describe('TableController (CRUD)', () => {
    let controller: TableController
    let service: Record<string, any>
    let res: any
    let next: any

    const reqFor = (params: Record<string, string> = {}, body: Record<string, unknown> = {}, query: Record<string, unknown> = {}): any => ({
        params: { restaurantId: 'rest-1', ...params },
        body,
        query
    })

    beforeEach(() => {
        service = {
            create: vi.fn().mockResolvedValue(baseTable),
            update: vi.fn().mockResolvedValue({ ...baseTable, capacity: 6 }),
            getById: vi.fn().mockResolvedValue(baseTable),
            listByRestaurant: vi.fn().mockResolvedValue([baseTable]),
            delete: vi.fn().mockResolvedValue(undefined)
        }
        controller = new TableController(service as unknown as TableService)
        res = buildRes()
        next = vi.fn()
    })

    it('should respond 201 with the created table', async () => {
        await controller.create(reqFor({}, { number: 5, capacity: 4, description: 'Mesa junto a la ventana' }), res, next)

        expect(res.status).toHaveBeenCalledWith(201)
        expect(res.json).toHaveBeenCalledWith({
            id: 't1',
            restaurantId: 'rest-1',
            number: 5,
            description: 'Mesa junto a la ventana',
            capacity: 4,
            status: 'libre',
            reservedAt: null,
            reservedFor: null,
            reservationCode: null,
            createdAt: '2026-11-20T10:00:00.000Z',
            updatedAt: '2026-11-20T10:00:00.000Z'
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('should respond 200 with all tables of the restaurant', async () => {
        await controller.getAll(reqFor(), res, next)

        expect(service.listByRestaurant).toHaveBeenCalledWith('rest-1', undefined)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith([
            expect.objectContaining({ id: 't1', restaurantId: 'rest-1' })
        ])
        expect(next).not.toHaveBeenCalled()
    })

    it('should pass the status filter to the service', async () => {
        await controller.getAll(reqFor({}, {}, { status: 'libre' }), res, next)

        expect(service.listByRestaurant).toHaveBeenCalledWith('rest-1', 'libre')
        expect(res.status).toHaveBeenCalledWith(200)
        expect(next).not.toHaveBeenCalled()
    })

    it('should delegate invalid status filters to next', async () => {
        service.listByRestaurant.mockRejectedValueOnce(new InvalidTableStatusError())

        await controller.getAll(reqFor({}, {}, { status: 'pausada' }), res, next)

        expect(next).toHaveBeenCalledWith(expect.any(InvalidTableStatusError))
        expect(res.status).not.toHaveBeenCalled()
    })

    it('should respond 200 with one table', async () => {
        await controller.getById(reqFor({ tableId: 't1' }), res, next)

        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }))
        expect(next).not.toHaveBeenCalled()
    })

    it('should respond 200 with the updated table', async () => {
        await controller.update(reqFor({ tableId: 't1' }, { number: 5, capacity: 6, status: 'libre' }), res, next)

        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id: 't1', capacity: 6 }))
        expect(next).not.toHaveBeenCalled()
    })

    it('should respond 204 for delete', async () => {
        await controller.delete(reqFor({ tableId: 't1' }), res, next)

        expect(res.status).toHaveBeenCalledWith(204)
        expect(res.send).toHaveBeenCalled()
        expect(res.json).not.toHaveBeenCalled()
        expect(next).not.toHaveBeenCalled()
    })

    it('should delegate service errors to next', async () => {
        service.getById.mockRejectedValueOnce(new TableNotFoundError())

        await controller.getById(reqFor({ tableId: 't1' }), res, next)

        expect(next).toHaveBeenCalledWith(expect.any(TableNotFoundError))
        expect(res.status).not.toHaveBeenCalled()
        expect(res.json).not.toHaveBeenCalled()
    })
})

describe('TableController (estado, ocupación y disponibilidad)', () => {
    let controller: TableController
    let service: Record<string, any>
    let res: any
    let next: any

    const reqFor = (params: Record<string, string> = {}, body: Record<string, unknown> = {}, query: Record<string, unknown> = {}): any => ({
        params: { restaurantId: 'rest-1', ...params },
        body,
        query
    })

    beforeEach(() => {
        service = {
            changeStatus: vi.fn().mockResolvedValue({
                ...baseTable,
                status: 'reservada',
                reservedAt: '2026-11-24T20:30:00.000Z',
                reservedFor: 'Ana Ruiz · 600123456',
                reservationCode: 'ABCD'
            }),
            occupy: vi.fn().mockResolvedValue({ ...baseTable, status: 'ocupada' }),
            listAvailable: vi.fn().mockResolvedValue([baseTable]),
            redeemReservation: vi.fn().mockResolvedValue({
                ...baseTable,
                status: 'ocupada',
                reservedAt: null,
                reservedFor: null,
                reservationCode: null
            })
        }
        controller = new TableController(service as unknown as TableService)
        res = buildRes()
        next = vi.fn()
    })

    it('should respond 200 with the table after changing its status', async () => {
        await controller.changeStatus(
            reqFor({ tableId: 't1' }, { status: 'reservada', reservedAt: '2026-11-24T20:30:00.000Z', reservedFor: 'Ana Ruiz · 600123456' }),
            res,
            next
        )

        expect(service.changeStatus).toHaveBeenCalledWith('t1', {
            status: 'reservada',
            reservedAt: '2026-11-24T20:30:00.000Z',
            reservedFor: 'Ana Ruiz · 600123456'
        })
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ status: 'reservada', reservationCode: 'ABCD' }))
        expect(next).not.toHaveBeenCalled()
    })

    it('should redeem a reservation and respond 200 with the occupied table', async () => {
        await controller.redeem(reqFor({}, { code: 'abcd', partySize: 2 }), res, next)

        expect(service.redeemReservation).toHaveBeenCalledWith('rest-1', 'abcd', 2)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
            status: 'ocupada',
            reservationCode: null
        }))
        expect(next).not.toHaveBeenCalled()
    })

    it('should delegate redeem errors to next', async () => {
        service.redeemReservation.mockRejectedValueOnce(new TableNotAvailableError())

        await controller.redeem(reqFor({}, { code: 'ABCD', partySize: 2 }), res, next)

        expect(next).toHaveBeenCalledWith(expect.any(TableNotAvailableError))
        expect(res.status).not.toHaveBeenCalled()
    })

    it('should respond 200 with the occupied table', async () => {
        await controller.occupy(reqFor({ tableId: 't1' }, { partySize: 4 }), res, next)

        expect(service.occupy).toHaveBeenCalledWith('t1', 4)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ status: 'ocupada' }))
        expect(next).not.toHaveBeenCalled()
    })

    it('should convert minCapacity from the query and respond 200', async () => {
        await controller.getAvailable(reqFor({}, {}, { minCapacity: '4' }), res, next)

        expect(service.listAvailable).toHaveBeenCalledWith('rest-1', 4)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith([expect.objectContaining({ id: 't1' })])
        expect(res.json.mock.calls[0]?.[0]?.[0]).not.toHaveProperty('reservationCode')
        expect(next).not.toHaveBeenCalled()
    })

    it('should default minCapacity to 1 when missing', async () => {
        await controller.getAvailable(reqFor(), res, next)

        expect(service.listAvailable).toHaveBeenCalledWith('rest-1', 1)
        expect(res.status).toHaveBeenCalledWith(200)
    })

    it('should delegate validation errors to next', async () => {
        service.occupy.mockRejectedValueOnce(new TableNotAvailableError())

        await controller.occupy(reqFor({ tableId: 't1' }, { partySize: 4 }), res, next)

        expect(next).toHaveBeenCalledWith(expect.any(TableNotAvailableError))
        expect(res.status).not.toHaveBeenCalled()
        expect(res.json).not.toHaveBeenCalled()
    })
})
