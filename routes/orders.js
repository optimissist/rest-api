const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin'); //use Require logIn anywhere req.user.id or req.user is called

const orderRouter = express.Router();

//get information about users orders
orderRouter.get('/', requireLogin, async (req, res) => {
  try {
    // Only this member's rows, newest first
    const result = await db.query(
      'SELECT * FROM orders WHERE user_id = $1 ORDER BY date_created DESC, id DESC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Could not load orders' });
  }
});

//get one order with products
orderRouter.get('/:orderId', requireLogin, async (req, res) => {
  try {
    // Matching user_id too means users can't see each other's carts
    const orderResult = await db.query(
      'SELECT * FROM orders WHERE id = $1 AND user_id = $2',
      [req.params.orderId, req.user.id]
    );
    const order = orderResult.rows[0];
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // The products in this cart, with each title/name
    const orderItems = await db.query(
      `SELECT order_items.id, order_items.games_id, games.title, games.price as "Game Price", order_items.console_id, consoles.name, consoles.price as "Console Price"
       FROM order_items
       LEFT JOIN games ON order_items.games_id = games.id
       LEFT JOIN consoles ON order_items.console_id = consoles.id
       WHERE order_items.order_id = $1
       ORDER BY order_items.id`,
      [order.id]
    );

    res.json({ ...order, orderItems: orderItems.rows });
  } catch (err) {
    res.status(500).json({ message: 'Could not load order' });
  }
});

//change status of order
// Body: { "status": "Ready" }
orderRouter.put('/:orderId', requireLogin, async (req, res) => {
  const { status } = req.body;

  // Check against the enum's values before touching the database
  const allowedStatuses = ['Pending', 'Sent', 'Delivered'];
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: 'status must be Pending, Sent, Delivered' });
  }

  try {
    const result = await db.query(
      `UPDATE orders
       SET status = $1
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [status, req.params.orderId, req.user.id]
    );

    // No row came back: the order doesn't exist or isn't theirs
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Order not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Could not update order' });
  }
});

//delete a cart
orderRouter.delete('/:orderId', requireLogin, async (req, res) => {
  try {
    //order rows go with it through ON DELETE CASCADE
    const result = await db.query(
      'DELETE FROM orders WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.orderId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'order not found' });
    }

    res.sendStatus(204);
  } catch (err) {
    res.status(500).json({ message: 'Could not cancel order' });
  }
});

module.exports = orderRouter;