
import express from 'express';

const router = express.Router();

const SOURCE_API =
    'https://cricket-score-bug-cxh59h21.v0.build/api/live';

router.get('/source', async (_req, res) => {
    try {
        const username = process.env.SCORE_BUG_API_USERNAME;
        const password = process.env.SCORE_BUG_API_PASSWORD;

        if (!username || !password) {
            return res.status(503).json({
                success: false,
                error: 'Score Bug API credentials are not configured'
            });
        }

        const credentials = Buffer
            .from(`${username}:${password}`)
            .toString('base64');

        const response = await fetch(SOURCE_API, {
            method: 'GET',
            headers: {
                Authorization: `Basic ${credentials}`,
                Accept: 'application/json'
            },
            signal: AbortSignal.timeout(15000)
        });

        if (!response.ok) {
            return res.status(502).json({
                success: false,
                error: 'Score Bug API request failed',
                upstreamStatus: response.status
            });
        }

        const matchData = await response.json();

        return res.json({
            success: true,
            source: 'Cricket Score Bug',
            match: matchData
        });

    } catch (error) {
        console.error('Live source API error:', error.message);

        return res.status(502).json({
            success: false,
            error: 'Unable to fetch live match data'
        });
    }
});

export default router;
