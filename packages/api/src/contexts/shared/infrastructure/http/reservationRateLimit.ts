import type { Response, NextFunction } from 'express'
import type { AuthRequest } from './middlewares.js'

const WINDOW_MS = 60_000
const MAX_ATTEMPTS = 10

interface Bucket {
    count: number
    resetAt: number
}

const buckets = new Map<string, Bucket>()

export const reservationRedeemRateLimit = (req: AuthRequest, res: Response, next: NextFunction): void => {
    const now = Date.now()
    const key = `${req.user?.id ?? req.ip}:${req.params.restaurantId}`
    const bucket = buckets.get(key)

    if (!bucket || bucket.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + WINDOW_MS })
        next()
        return
    }

    if (bucket.count >= MAX_ATTEMPTS) {
        res.status(429).json({
            error: 'TooManyRequests',
            message: 'Too many reservation code attempts. Try again later.'
        })
        return
    }

    bucket.count += 1
    next()
}

export const resetReservationRateLimit = (): void => {
    buckets.clear()
}
