const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

/**
 * CINEPHILE BACKEND SERVER
 * ------------------------
 * This server provides a RESTful API to manage the movie database.
 * It uses a local JSON file ('data/movies.json') for persistent storage.
 */

const app = express();
const PORT = 3500;
const DATA_FILE = path.join(__dirname, 'data', 'movies.json');

// --- Middleware Setup ---
app.use(cors()); // Enable Cross-Origin Resource Sharing for frontend access
app.use(express.json()); // Parse incoming JSON request bodies
app.use(express.static(__dirname)); // Serve static files (HTML, CSS, JS) from the root directory

/**
 * HELPER: Read data from JSON file
 * @returns {Array} List of movie objects
 */
const readData = () => {
    try {
        if (!fs.existsSync(DATA_FILE)) return [];
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        if (!raw.trim()) return [];
        const parsed = JSON.parse(raw);
        // Normalize data: ensure we always return an array of movies
        return parsed.movies || (Array.isArray(parsed) ? parsed : []);
    } catch (err) {
        console.error("Read Error:", err);
        return [];
    }
};

/**
 * HELPER: Write data to JSON file
 * @param {Array} data - The array of movies to save
 */
const writeData = (data) => {
    // Save as an object { movies: [...] } for better structure
    fs.writeFileSync(DATA_FILE, JSON.stringify({ movies: data }, null, 2));
};

// --- API Endpoints ---

/**
 * GET /movies
 * Retrieves the full list of movies from the archive.
 */
app.get('/movies', (req, res) => {
    try {
        const movies = readData();
        res.json(movies);
    } catch (err) {
        res.status(500).json({ error: "Failed to read database" });
    }
});

/**
 * POST /movies
 * Adds a new movie to the archive.
 * Generates a unique ID based on the current timestamp.
 */
app.post('/movies', (req, res) => {
    const movies = readData();
    const newMovie = { ...req.body, id: Date.now().toString() };
    movies.unshift(newMovie); // Add new movie to the beginning of the list
    writeData(movies);
    res.status(201).json(newMovie);
});

/**
 * PUT /movies/:id
 * Updates an existing movie's details by its unique ID.
 */
app.put('/movies/:id', (req, res) => {
    const { id } = req.params;
    let movies = readData();
    const index = movies.findIndex(m => m.id === id);
    if (index !== -1) {
        // Merge existing ID with new data from request body
        movies[index] = { ...req.body, id };
        writeData(movies);
        res.json(movies[index]);
    } else {
        res.status(404).json({ error: "Movie not found" });
    }
});

/**
 * DELETE /movies/:id
 * Removes a movie from the archive by its unique ID.
 */
app.delete('/movies/:id', (req, res) => {
    const { id } = req.params;
    let movies = readData();
    const filtered = movies.filter(m => m.id !== id);
    if (movies.length !== filtered.length) {
        writeData(filtered);
        res.status(204).send(); // Success, no content to return
    } else {
        res.status(404).json({ error: "Movie not found" });
    }
});

// Start the server
app.listen(PORT, () => {
    console.log(`CINEPHILE Server running at http://localhost:${PORT}`);
});

