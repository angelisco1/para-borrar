import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import app from '../app.js'
import { dbConfig } from '@config/database.js'
import { resetReservationRateLimit } from '@shared/infrastructure/http/reservationRateLimit.js'

const JWT_SECRET = 'super-secret-resttek-key'

const tokenFor = (role: string): string => jwt.sign({ id: 'u1', role }, JWT_SECRET)

describe('table redeem routes (integration)', () => {
    beforeAll(async () => {
        resetReservationRateLimit()
        await dbConfig.initialize()

        const now = new Date().toISOString()
        await dbConfig.run(
            'INSERT INTO restaurants (id, name, address, email, phone, owner_first_name, owner_last_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ['r1', 'La Trattoria', 'Calle Mayor 10', 'info@trattoria.com', '+34 612345678', 'Carlos', 'García', now, now]
        )
        await dbConfig.run(
            'INSERT INTO tables (id, number, description, capacity, status, reserved_at, reserved_for, reservation_code, restaurant_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ['t-reserved', 1, null, 4, 'reservada', '2026-11-24T20:30:00.000Z', 'Ana Ruiz', 'ABCD', 'r1', now, now]
        )
        await dbConfig.run(
            'INSERT INTO tables (id, number, description, capacity, status, reserved_at, reserved_for, reservation_code, restaurant_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ['t-free', 2, null, 4, 'libre', null, null, 'FREE', 'r1', now, now]
        )
    })

    afterAll(async () => {
        await dbConfig.close()
    })

    it('should let an authenticated cliente redeem a reservation case-insensitively', async () => {
        const response = await request(app)
            .post('/api/v1/restaurants/r1/tables/redeem')
            .set('Authorization', `Bearer ${tokenFor('cliente')}`)
            .send({ code: 'abcd', partySize: 2 })

        expect(response.status).toBe(200)
        expect(response.body).toMatchObject({
            id: 't-reserved',
            status: 'ocupada',
            reservedAt: null,
            reservedFor: null,
            reservationCode: null
        })
    })

    it('should reject a code that has already been redeemed', async () => {
        const response = await request(app)
            .post('/api/v1/restaurants/r1/tables/redeem')
            .set('Authorization', `Bearer ${tokenFor('cliente')}`)
            .send({ code: 'ABCD', partySize: 2 })

        expect(response.status).toBe(400)
        expect(response.body).toEqual({
            error: 'InvalidReservationCodeError',
            message: 'Invalid reservation code'
        })
    })

    it('should not expose reservationCode in the public tables endpoint', async () => {
        const response = await request(app)
            .get('/api/v1/public/restaurants/r1/tables?minCapacity=1')

        expect(response.status).toBe(200)
        expect(response.body).toHaveLength(1)
        expect(response.body[0]).not.toHaveProperty('reservationCode')
    })
})
