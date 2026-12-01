const express = require('express');
const app = express();
const cors = require('cors');
const session = require('express-session');
require('dotenv').config();

app.use(cors());
app.use(express.json()); //express json middleware

app.use(session({
  secret: 'a-long-random-string-here', // Used to sign the session ID cookie
  resave: false, // if true Forces session to be saved back to the store even if unmodified -- false is standard
  saveUninitialized: false, // if true Forces an uninitialized (new but not modified) session to be saved -- false is standard
  cookie: { 
    maxAge: 60000, // Cookie expiration time in milliseconds (e.g., 1 minute)
    httpOnly: true, // Mitigates XSS attacks by denying JavaScript access to the cookie
    secure: false,  // Set to true if running over HTTPS
    sameSite: 'lax' // Protects against CSRF attacks
  }
}));

// designate which PORT the server will listen on
const PORT = process.env.PORT || 4001;

app.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});
