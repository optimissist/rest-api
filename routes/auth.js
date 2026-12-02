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
    console.log(err);
        res.status(500).json({message: 'Signup Failed'});
}
})

authRouter.post('/login', passport.authenticate('local'), (req, res) => {
  const { password, ...users } = req.user;
  res.json(users);
});

authRouter.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    res.json({ message: 'Signed out' });
  });
});

 
module.exports = authRouter;