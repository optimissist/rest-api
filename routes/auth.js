const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const passport = require('passport');

const authRouter = express.Router();


authRouter.post('/register', async (req, res) => {
    const { first_name, last_name, email_address, password, address } = req.body; //all not null items from users db
    try {
        const existing = await db.query('select id from users where email_address = $1', [email_address]);
        if (existing.rows.length > 0) {
            return res.status(409).json({message: 'This email already has an account'})
    } 
     // 2. Hash the password
    const passwordHash = await bcrypt.hash(password, 10);

    // 3. Insert the user, and get back the new row without the hash
    const result = await db.query(
      'INSERT INTO users (first_name, last_name, email_address, password, address) VALUES ($1, $2, $3, $4, $5) RETURNING first_name, last_name, email_address, id, address',
      [first_name, last_name, email_address, passwordHash, address]
    );

    res.status(201).json(result.rows[0]);
} catch (err) {
        res.status(500).json({message: 'Signup Failed'});
}
})

function saveGuestSession(req, res, next) {
  req.guestSessionId = req.sessionID;
  next();
}

authRouter.post('/login',
  saveGuestSession,              // 1. remember the guest id
  passport.authenticate('local'), // 2. log in (session id changes here)
  mergeGuestCart,                 // 3. merge using the remembered id
  (req, res) => {
    res.json({ message: 'Logged in', member: { id: req.user.id } });
  }
);

// Runs AFTER passport.authenticate, so req.user is set.
async function mergeGuestCart(req, res, next) {
  try {
    // Did this visitor have a tab while they were a guest?
    const guest = await db.query(
      'SELECT * FROM cart WHERE session_id = $1',
      [req.guestSessionId]
    );
    const guestTab = guest.rows[0];
    if (!guestTab) {
      return next(); // nothing to merge
    }

    // Does the member already have a cart of their own?
    const user = await db.query(
      'SELECT * FROM cart WHERE user_id = $1',
      [req.user.id]
    );
    const userTab = user.rows[0];

    // Case 1: no member tab, so the guest tab simply becomes theirs.
    // Setting member_id and clearing session_id in ONE update keeps
    // the "one of the two is set" check happy the whole time.
    if (!userTab) {
      await db.query(
        'UPDATE cart SET user_id = $1, session_id = NULL WHERE id = $2',
        [req.user.id, guestTab.id]
      );
      return next();
    }

    // Case 2: both tabs exist.
    // Step A: same plant or pot on both tabs, so add the guest
    // quantity onto the member's row
    await db.query(
      `UPDATE cart_items AS m
       SET quantity = m.quantity + g.quantity
       FROM cart_items AS g
       WHERE m.cart_id = $1
         AND g.cart_id = $2
         AND (m.games_id = g.games_id OR m.console_id = g.console_id)`,
      [userTab.id, guestTab.id]
    );

    // Step B: items only the guest tab has get moved over
    await db.query(
      `UPDATE cart_items AS g
       SET cart_id = $1
       WHERE g.cart_id = $2
         AND NOT EXISTS (
           SELECT 1 FROM cart_items AS m
           WHERE m.cart_id = $1
             AND (m.games_id = g.games_id OR m.console_id = g.console_id)
         )`,
      [userTab.id, guestTab.id]
    );

    // Step C: delete the guest tab. Its leftover rows (the ones
    // already added in Step A) go with it through ON DELETE CASCADE.
    await db.query('DELETE FROM cart WHERE id = $1', [guestTab.id]);

    next();
  } catch (err) {
    next(err);
  }
}

authRouter.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    res.json({ message: 'Signed out' });
  });
});

 
module.exports = authRouter;