import express from 'express';
import axios from 'axios';
import db from './db.js';
import { connectToBroker, publishMessage } from './broker.js';

const app = express();
app.use(express.json());

// RabbitMQ
connectToBroker().catch(err => console.error('Broker init error', err));

// Create order
app.post('/', async (req, res) => {
    try {
        // 1. Validate request body
        const { productId, quantity } = req.body;

        if (!productId) {
            return res.status(400).json({ error: 'productId required' });
        }

        if (!quantity || quantity <= 0) {
            return res.status(400).json({ error: 'quantity must be positive' });
        }

        // 2. Get product details from Product Service
        let product;

        try {
            const response = await axios.get(
                `${process.env.PRODUCT_SERVICE_URL}/${productId}`,
                { timeout: 3000 }
            );

            product = response.data;
        } catch (err) {
            console.error('Product service error:', err.message);

            if (err.response?.status === 404) {
                return res.status(404).json({ error: 'Product not found' });
            }

            return res.status(503).json({
                error: 'Product service unavailable'
            });
        }

        // 3. Insert order into database
        const result = await db.query(
            `INSERT INTO orders (product_id, quantity, status)
             VALUES ($1, $2, 'PENDING')
             RETURNING *`,
            [productId, quantity]
        );

        const order = result.rows[0];

        // 4. Publish order.created event
        await publishMessage('order.created', {
            orderId: order.id,
            productId: product.id,
            title: product.title,
            quantity
        });

        // 5. Return order details
        res.status(201).json(order);

    } catch (err) {
        console.error('Create order error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// List orders
app.get('/', async (_req, res) => {
  const r = await db.query('SELECT * FROM orders ORDER BY id DESC');
  res.json(r.rows);
});

// Get order by id
app.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const r = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
  if (r.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
  res.json(r.rows[0]);
});

const PORT = 8003;
app.listen(PORT, () => console.log(`Order Service running on ${PORT}`));
