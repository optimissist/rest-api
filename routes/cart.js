const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin');

const cartRouter = express.Router();


// finds a cart only if it belongs to the current visitor: matching user_id when logged in, or session_id (req.sessionID) when a guest
// Returns undefined if the cart doesn't exist OR belongs to someone else.
async function isOwnCart(cartId, req) {
  if (req.isAuthenticated()) {
    // Logged-in member: the cart's member_id must be theirs
    const result = await db.query(
      'SELECT * FROM cart WHERE id = $1 AND user_id = $2',
      [cartId, req.user.id]
    );
    return result.rows[0];
  }

  // Guest: the cart session_id must match this visitor's session
  const result = await db.query(
    'SELECT * FROM cart WHERE id = $1 AND session_id = $2',
    [cartId, req.sessionID]
  );
  return result.rows[0];
}

// POST /cart
// Opens a cart for whoever is making the request.
cartRouter.post('/', async (req, res) => {
  try {
    let result;

    if (req.isAuthenticated()) {
      // Logged-in member: the cart is linked to their member id
      result = await db.query(
        'INSERT INTO cart (user_id) VALUES ($1) RETURNING *',
        [req.user.id]
      );
    } else {
      // Guest: the tab is linked to their session id
      result = await db.query(
        'INSERT INTO cart (session_id) VALUES ($1) RETURNING *',
        [req.sessionID]
      );
      // With saveUninitialized: false, a guest's session is thrown away
      // unless something is stored in it. Storing the tab id keeps it,
      // so req.sessionID stays the same on the guest's next request.
      req.session.cartId = result.rows[0].id;
    }

    res.status(201).json(result.rows[0]);
  } catch (err) {
    // 23505: user_id and session_id are UNIQUE, so this visitor already has a tab
    if (err.code === '23505') {
      return res.status(409).json({ message: 'You already have a cart open' });
    }
    res.status(500).json({ message: 'Could not open cart' });
  }
});

// cartRouter /cart/:cartId
cartRouter.get('/:cartId', async (req, res) => {
  try {
    const cart = await isOwnCart(req.params.cartId, req);
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    const items = await db.query(
      `SELECT cart_items.id, cart_items.quantity,
              cart_items.games_id, cart_items.console_id,
              COALESCE(games.title, consoles.name) AS name,
              COALESCE(games.price, consoles.price) AS price,
              COALESCE(games.price, consoles.price) * cart_items.quantity AS line_total
       FROM cart_items
       LEFT JOIN games ON cart_items.games_id = games.id
       LEFT JOIN consoles ON cart_items.console_id = consoles.id
       WHERE cart_items.cart_id = $1
       ORDER BY cart_items.id`,
      [cart.id]
    );

    const total = await db.query(
      `SELECT COALESCE(SUM(COALESCE(games.price, consoles.price) * cart_items.quantity), 0) AS total
       FROM cart_items
       LEFT JOIN games ON cart_items.games_id = games.id
       LEFT JOIN consoles ON cart_items.console_id = consoles.id
       WHERE cart_items.cart_id = $1`,
      [cart.id]
    );

    res.json({ id: cart.id, items: items.rows, total: total.rows[0].total });
  } catch (err) {
    res.status(500).json({ message: 'Could not load cart' });
  }
});

// POST /cart/:cartId/items
// Body: { "games_id": 2, "quantity": 1 }  or  { "console_id": 1, "quantity": 2 }
cartRouter.post('/:cartId/items', async (req, res) => {
  const { games_id, console_id, quantity } = req.body;

  // Exactly one of games_id or console_id: both missing or both sent gets a 400
  if ((games_id === undefined) === (console_id === undefined)) {
    return res.status(400).json({ message: 'Send either games_id or console_id' });
  }
  if (!quantity || quantity < 1) {
    return res.status(400).json({ message: 'quantity must be 1 or more' });
  }

  try {
    const cart = await isOwnCart(req.params.cartId, req);
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    const result = await db.query(
      `INSERT INTO cart_items (cart_id, games_id, console_id, quantity)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [cart.id, games_id ?? null, console_id ?? null, quantity]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    // 23505: this game or console is already in the bag (unique pair)
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Already in the cart; change its quantity instead' });
    }
    // 23503: the plant_id or pot_id doesn't exist
    if (err.code === '23503') {
      return res.status(400).json({ message: 'That game or console does not exist' });
    }
    res.status(500).json({ message: 'Could not add item' });
  }
});

// PUT /cart/:cartId/items/:itemId
// Body: { "quantity": 3 }
// Changes how many of one games or consoles is in cart.
cartRouter.put('/:cartId/items/:itemId', async (req, res) => {
  const { quantity } = req.body;

  // Check the request body before touching the database
  if (!quantity || quantity < 1) {
    return res.status(400).json({ message: 'quantity must be 1 or more' });
  }

  try {
    // Ownership check: undefined if the cart doesn't exist or isn't this visitor's
    const cart = await isOwnCart(req.params.cartId, req);
    if (!cart) {
      return res.status(404).json({ message: 'cart not found' });
    }

    // Matching both the row id AND the cart id means a visitor can only
    // change an item that is actually on their own cart
    const result = await db.query(
      `UPDATE cart_items
       SET quantity = $1
       WHERE id = $2 AND cart_id = $3
       RETURNING *`,
      [quantity, req.params.itemId, cart.id]
    );

    // No row came back: that item id isn't on this cart
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Item not found in this cart' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Could not update item' });
  }
});

// DELETE /cart/:cartId/items/:itemId
// Takes one game or console off the cart completely.
cartRouter.delete('/:cartId/items/:itemId', async (req, res) => {
  try {
    // Ownership check: undefined if the cart doesn't exist or isn't this visitor's
    const cart = await isOwnCart(req.params.cartId, req);
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    // Matching both the row id AND the tab id means a visitor can only
    // remove an item that is actually on their own tab
    const result = await db.query(
      `DELETE FROM cart_items
       WHERE id = $1 AND cart_id = $2
       RETURNING *`,
      [req.params.itemId, cart.id]
    );

    // No row came back: that item id isn't on this tab
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Item not found in cart' });
    }

    // 204 No Content: it worked, and there's nothing to send back
    res.sendStatus(204);
  } catch (err) {
    res.status(500).json({ message: 'Could not remove item' });
  }
});

// DELETE /cart/:cartId
// removes cart.
cartRouter.delete('/:cartId', async (req, res) => {
  try {
    // Ownership check: undefined if the cart doesn't exist or isn't this visitor's
    const cart = await isOwnCart(req.params.cartId, req);
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    //deletes cart id
    await db.query('delete from cart where id=$1', [cart.id]);

    //deletes guest session
     if (!req.isAuthenticated()) {
      delete req.session.cartId;
    }

    // 204 No Content: it worked, and there's nothing to send back
    res.sendStatus(204);
  } catch (err) {
    res.status(500).json({ message: 'Could not delete cart' });
  }
});

// POST /cart/:cartId/checkout
// requireLogin runs first, so guests get a 401 and have to log in.
cartRouter.post('/:cartId/checkout', requireLogin, async (req, res) => {
  // Checkout runs several queries that must all succeed or all fail,
  // so it uses ONE client from the pool for a transaction
  const client = await db.pool.connect();

  try {
    const cart = await isOwnCart(req.params.cartId, req);
    if (!cart) {
      return res.status(404).json({ message: 'cart not found' });
    }

    // Everything on the cart, with each item's price and stock
    const items = await db.query(
      `SELECT cart_items.id, cart_items.quantity,
              cart_items.games_id, cart_items.console_id,
              COALESCE(games.title, consoles.name) AS name,
              COALESCE(games.stock, consoles.stock) AS stock
       FROM cart_items
       LEFT JOIN games ON cart_items.games_id = games.id
       LEFT JOIN consoles ON cart_items.console_id = consoles.id
       WHERE cart_items.cart_id = $1`,
      [cart.id]
    );

    // Nothing in cart
    if (items.rows.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    // Any item asking for more than is in stock
    const shortItems = items.rows.filter((item) => item.quantity > item.stock);
    if (shortItems.length > 0) {
      return res.status(400).json({
        message: 'Not enough stock',
        items: shortItems.map((item) => item.name),
      });
    }

    // Payment: simulated, so it always "succeeds"
    const paymentSucceeded = true;
    if (!paymentSucceeded) {
      return res.status(402).json({ message: 'Payment failed' });
    }

    // Total worked out in SQL, the same way the GET route does it
    const totalResult = await db.query(
      `SELECT SUM(COALESCE(games.price, consoles.price) * cart_items.quantity) AS total
       FROM cart_items
       LEFT JOIN games ON cart_items.games_id = games.id
       LEFT JOIN consoles ON cart_items.console_id = consoles.id
       WHERE cart_items.cart_id = $1`,
      [cart.id]
    );
    const total = totalResult.rows[0].total;

    // From here on, every query is part of one transaction
    await client.query('BEGIN');

    // The order row
    const orderResult = await client.query(
      `INSERT INTO orders (user_id, total_price, date_created, status)
       VALUES ($1, $2, NOW(), 'Pending') 
       RETURNING *`, //pending is the status after the order is created. needs to match enum
      [req.user.id, total]
    );
    const order = orderResult.rows[0];

    // Copy every tab item into order_items, saving today's price
    await client.query(
      `INSERT INTO order_items (order_id, games_id, console_id, quantity, price_per_item)
       SELECT $1, cart_items.games_id, cart_items.console_id, cart_items.quantity,
              COALESCE(games.price, consoles.price)
       FROM cart_items
       LEFT JOIN games ON cart_items.games_id = games.id
       LEFT JOIN consoles ON cart_items.console_id = consoles.id
       WHERE cart_items.cart_id = $2`,
      [order.id, cart.id]
    );

    // Take the bought quantities off the stock
    await client.query(
      `UPDATE games
       SET stock = games.stock - cart_items.quantity
       FROM cart_items
       WHERE cart_items.games_id = games.id
         AND cart_items.cart_id = $1`,
      [cart.id]
    );
    await client.query(
      `UPDATE consoles
       SET stock = consoles.stock - cart_items.quantity
       FROM cart_items
       WHERE cart_items.console_id = consoles.id
         AND cart_items.cart_id = $1`,
      [cart.id]
    );

    // Empty the tab (the tab itself stays, ready for next time)
    await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cart.id]);

    // All steps worked: save them for real
    await client.query('COMMIT');

    // 9.9 Send back the new order with its items
    const orderItems = await client.query(
      'SELECT * FROM order_items WHERE order_id = $1 ORDER BY id',
      [order.id]
    );
    res.status(201).json({ ...order, items: orderItems.rows });
  } catch (err) {
    // Something failed partway: undo every step since BEGIN
    await client.query('ROLLBACK');
    res.status(500).json({ message: 'Checkout failed' });
  } finally {
    // Always hand the client back to the pool
    client.release();
  }
});

module.exports = cartRouter;