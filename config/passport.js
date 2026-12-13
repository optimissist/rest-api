// config/passport.js
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcrypt');
const db = require('../db');

passport.use(
  new LocalStrategy(
    { usernameField: 'email_address', passwordField: 'password' },
    async function (email_address, password, done) {
      try {
        const result = await db.query(
          'SELECT * FROM users WHERE email_address = $1',
          [email_address]
        );
        const user = result.rows[0];

        if (!user) {
          return done(null, false);
        }

        const matchedPassword = await bcrypt.compare(password, user.password);
        if (!matchedPassword) {
          return done(null, false);
        }

        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }
  )
);

// Serialize a user
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize a user
passport.deserializeUser(async (id, done) => {
    try {
        const result = await db.query(
            'select * from users where id = $1', [id]
        )
        const user = result.rows[0]
        done(null, user);
    } catch (err) {
        return done(err)
    }
});