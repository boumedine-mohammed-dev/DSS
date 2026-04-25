// ============================================================
// CINEPHILE APP - app.js
// Logic for UI interactions, state management, and API calls.
// ============================================================

// ---- Global Configuration & State ----
const API_BASE_URL = '/movies';    // Base endpoint for our Express backend
const SCHEMA_URL = '/schema/movies.schema.json'; // Path to the official JSON schema

let movieSchema = null;   // Will be populated from the official schema file
let movies = [];          // Original list from server
let filteredMovies = [];  // List after applying search/filters
let editingId = null;     // ID of the movie being edited (null if adding)
let deleteTargetId = null;// ID of the movie targeted for deletion

/**
 * Validates a data object against a JSON-schema like object.
 * Dynamically checks for required fields, types, and constraints.
 * 
 * @param {Object} data - The movie data to validate.
 * @param {Object} schema - The schema to validate against.
 * @returns {Array} List of error objects { field, message }.
 */
function validateSchema(data, schema) {
  const errors = [];
  const props = schema.properties || {};

  // 1. Check for missing required fields
  if (schema.required) {
    schema.required.forEach(field => {
      // Skip 'id' validation in frontend as it's handled by the server
      if (field === 'id') return; 
      
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        errors.push({ field, message: 'Required' });
      }
    });
  }

  // 2. Validate individual property constraints
  for (const [field, constraints] of Object.entries(props)) {
    const value = data[field];
    
    // Skip if field is optional and empty
    if (value === undefined || value === null || value === '') continue;

    // String constraints
    if (constraints.type === 'string') {
      if (constraints.minLength && value.length < constraints.minLength) {
        errors.push({ field, message: `Too short (min ${constraints.minLength})` });
      }
      if (constraints.maxLength && value.length > constraints.maxLength) {
        errors.push({ field, message: `Too long (max ${constraints.maxLength})` });
      }
      if (constraints.enum && !constraints.enum.includes(value)) {
        errors.push({ field, message: 'Invalid option' });
      }
    }

    // Number/Integer constraints
    if (constraints.type === 'number' || constraints.type === 'integer') {
      const numValue = Number(value);
      if (isNaN(numValue)) {
        errors.push({ field, message: 'Must be a number' });
      } else {
        if (constraints.minimum !== undefined && numValue < constraints.minimum) {
          errors.push({ field, message: `Min ${constraints.minimum}` });
        }
        if (constraints.maximum !== undefined && numValue > constraints.maximum) {
          errors.push({ field, message: `Max ${constraints.maximum}` });
        }
      }
    }
  }

  return errors;
}

// ---- DOM Element Selectors ----
const moviesGrid = document.getElementById('moviesGrid');
const emptyState = document.getElementById('emptyState');
const searchInput = document.getElementById('searchInput');
const genreFilter = document.getElementById('genreFilter');
const sortFilter = document.getElementById('sortFilter');
const totalCount = document.getElementById('totalCount');
const movieModal = document.getElementById('movieModal');
const movieForm = document.getElementById('movieForm');
const confirmModal = document.getElementById('confirmModal');
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
const toastContainer = document.getElementById('toastContainer');
const modalTitle = document.getElementById('modalTitle');

// Detail Modal Elements
const detailModal = document.getElementById('detailModal');
const detailImage = document.getElementById('detailImage');
const detailTitle = document.getElementById('detailTitle');
const detailSubtitle = document.getElementById('detailSubtitle');
const detailRating = document.getElementById('detailRating');
const detailGenre = document.getElementById('detailGenre');
const detailDescription = document.getElementById('detailDescription');
const detailEditBtn = document.getElementById('detailEditBtn');

// ============================================
// DATA OPERATIONS (API FETCH & SYNC)
// ============================================

/**
 * Loads the official movie schema from the external JSON file.
 * We extract the 'movie' definition for direct object validation.
 */
async function loadSchema() {
  try {
    const res = await fetch(SCHEMA_URL);
    if (!res.ok) throw new Error("Could not load validation schema.");
    const fullSchema = await res.json();
    
    // Extract the individual movie entry definition from the main schema
    movieSchema = fullSchema.definitions.movie;
    console.log("Schema loaded successfully:", movieSchema.title);
  } catch (err) {
    console.error("Schema Load Error:", err);
    showToast("Validation system offline", "error");
  }
}

/**
 * Fetches the movie list from the backend API.
 * Updates local state and triggers UI refresh.
 */
async function loadMovies() {
  showSkeletons(); // Show loading placeholders

  try {
    const res = await fetch(API_BASE_URL);
    if (!res.ok) throw new Error("Could not fetch movies database.");

    const data = await res.json();
    // Support both { movies: [] } and raw [] response formats
    movies = data.movies || data;
    updateUI();
  } catch (err) {
    console.error(err);
    movies = [];
    updateUI();
    showToast("Error loading movies archive", "error");
  }
}

/**
 * Updates the global movie count and refreshes filters.
 */
function updateUI() {
  totalCount.textContent = movies.length;
  filterAndSort();
}

/**
 * Applies search, genre filters, and sorting to the movie list.
 * Results are stored in 'filteredMovies' and rendered to the grid.
 */
function filterAndSort() {
  const search = searchInput.value.toLowerCase().trim();
  const genre = genreFilter.value;
  const sort = sortFilter.value;

  // Filter logic
  filteredMovies = movies.filter(m => {
    const matchSearch = !search ||
      m.title.toLowerCase().includes(search) ||
      m.director.toLowerCase().includes(search);
    const matchGenre = !genre || m.genre === genre;
    return matchSearch && matchGenre;
  });

  // Sorting logic
  filteredMovies.sort((a, b) => {
    if (sort === 'year-desc') return b.year - a.year;
    if (sort === 'year-asc') return a.year - b.year;
    if (sort === 'rating-desc') return b.rating - a.rating;
    if (sort === 'title-asc') return a.title.localeCompare(b.title);
    return 0;
  });

  renderMovies();
}

// ============================================
// RENDERING
// ============================================
// ============================================
// UI RENDERING
// ============================================

/**
 * Displays animated skeleton loaders while data is fetching.
 */
function showSkeletons() {
  moviesGrid.innerHTML = '';
  moviesGrid.classList.remove('hidden');
  emptyState.classList.add('hidden');
  for (let i = 0; i < 5; i++) {
    moviesGrid.innerHTML += `
      <div class="space-y-4 group">
        <div class="aspect-[2/3] w-full shimmer rounded-xl border border-white/5"></div>
        <div class="space-y-2">
          <div class="h-4 w-3/4 shimmer rounded opacity-40"></div>
          <div class="h-3 w-1/2 shimmer rounded opacity-20"></div>
        </div>
      </div>`;
  }
}

/**
 * Renders the list of 'filteredMovies' into the grid.
 * Handles the empty state if no movies match the current filters.
 */
function renderMovies() {
  moviesGrid.innerHTML = '';

  // Show empty state if no results
  if (filteredMovies.length === 0) {
    moviesGrid.classList.add('hidden');
    emptyState.classList.remove('hidden');
    return;
  }

  moviesGrid.classList.remove('hidden');
  emptyState.classList.add('hidden');

  // Build and inject movie cards
  filteredMovies.forEach(movie => {
    const card = document.createElement('div');
    card.className = 'group relative flex flex-col';
    card.innerHTML = `
      <div class="poster-zoom aspect-[2/3] overflow-hidden rounded-lg mb-4 relative shadow-2xl border border-white/5 bg-zinc-900">
        <img class="w-full h-full object-cover transition-transform duration-500" 
             src="${movie.image || 'https://placehold.co/500x750/131313/e2e2e2?text=No+Poster'}" 
             alt="${movie.title}"
             onerror="this.src='https://placehold.co/500x750/131313/e2e2e2?text=No+Poster'">
        
        <!-- Hover Overlay with Actions -->
        <div class="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-6">
          <div class="flex gap-2">
            <button onclick="openDetailModal('${movie.id}')" class="bg-white/10 backdrop-blur-md p-2 rounded-full hover:bg-white hover:text-black transition-all active:scale-90" title="View Details">
              <span class="material-symbols-outlined text-lg">visibility</span>
            </button>
            <button onclick="openEditModal('${movie.id}')" class="bg-white/10 backdrop-blur-md p-2 rounded-full hover:bg-primary-container hover:text-white transition-all active:scale-90" title="Edit Movie">
              <span class="material-symbols-outlined text-lg">edit</span>
            </button>
            <button onclick="confirmDelete('${movie.id}')" class="bg-white/10 backdrop-blur-md p-2 rounded-full hover:bg-red-600 hover:text-white transition-all active:scale-90" title="Delete Movie">
              <span class="material-symbols-outlined text-lg">delete</span>
            </button>
          </div>
        </div>

        <!-- Rating Badge -->
        <div class="absolute top-4 left-4">
          <span class="bg-primary-container text-white text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-sm">${movie.rating.toFixed(1)}/10</span>
        </div>
      </div>

      <!-- Movie Details -->
      <div class="flex flex-col gap-1">
        <h3 class="font-headline-md text-base text-white group-hover:text-primary-container transition-colors truncate">${movie.title}</h3>
        <p class="text-zinc-500 text-xs font-label-md">${movie.year} • ${movie.director}</p>
        <div class="flex gap-2 mt-2">
          <span class="text-[10px] uppercase font-bold text-zinc-400 border border-zinc-800 px-2 py-0.5 rounded-sm">${movie.genre}</span>
        </div>
      </div>
    `;
    moviesGrid.appendChild(card);
  });
}

// ============================================
// MODAL CONTROLS
// ============================================

/**
 * General helper to show a modal.
 */
function openModal(modal) {
  modal.classList.remove('hidden-modal');
  document.body.style.overflow = 'hidden'; // Prevent background scrolling
}

/**
 * General helper to hide a modal.
 */
function closeModal(modal) {
  modal.classList.add('hidden-modal');
  document.body.style.overflow = ''; // Restore scrolling
}

// Expose to window for inline HTML onclick calls
window.closeModal = closeModal;

/**
 * Resets form and opens modal in "Add" mode.
 */
function openAddModal() {
  editingId = null;
  movieForm.reset();
  modalTitle.textContent = "Add New Masterpiece";
  clearErrors();
  openModal(movieModal);
}

/**
 * Pre-fills form and opens modal in "Edit" mode.
 * @param {string} id - The ID of the movie to edit.
 */
function openEditModal(id) {
  const movie = movies.find(m => m.id === id);
  if (!movie) return;

  editingId = id;
  modalTitle.textContent = "Update Masterpiece";
  clearErrors();

  // Populate form fields
  document.getElementById('fieldTitle').value = movie.title;
  document.getElementById('fieldYear').value = movie.year;
  document.getElementById('fieldDirector').value = movie.director;
  document.getElementById('fieldGenre').value = movie.genre;
  document.getElementById('fieldRating').value = movie.rating;
  document.getElementById('fieldDescription').value = movie.description || '';
  document.getElementById('imageUrl').value = movie.image || '';

  openModal(movieModal);
}

window.openEditModal = openEditModal;

/**
 * Opens the detail modal with full movie information.
 * @param {string} id - The ID of the movie to view.
 */
function openDetailModal(id) {
  const movie = movies.find(m => m.id === id);
  if (!movie) return;

  detailImage.src = movie.image || 'https://placehold.co/500x750/131313/e2e2e2?text=No+Poster';
  detailTitle.textContent = movie.title;
  detailSubtitle.textContent = `${movie.year} • Directed by ${movie.director}`;
  detailRating.textContent = `${movie.rating.toFixed(1)} / 10`;
  detailGenre.textContent = movie.genre;
  detailDescription.textContent = movie.description || "No description available for this masterpiece.";
  
  // Set up the edit button inside the detail modal
  detailEditBtn.onclick = () => {
    closeModal(detailModal);
    openEditModal(id);
  };

  openModal(detailModal);
}

window.openDetailModal = openDetailModal;

/**
 * Handles movie form submission (both Add and Edit).
 */
movieForm.addEventListener('submit', async e => {
  e.preventDefault();
  clearErrors();

  // Collect data from form
  const data = {
    title: document.getElementById('fieldTitle').value.trim(),
    year: parseInt(document.getElementById('fieldYear').value),
    director: document.getElementById('fieldDirector').value.trim(),
    genre: document.getElementById('fieldGenre').value,
    rating: parseFloat(document.getElementById('fieldRating').value),
    description: document.getElementById('fieldDescription').value.trim(),
    image: document.getElementById('imageUrl').value.trim()
  };

  // Ensure schema is loaded before validation
  if (!movieSchema) {
    showToast("Validation system not ready. Please refresh.", "error");
    return;
  }

  // Run schema validation using the dynamically loaded schema
  const errors = validateSchema(data, movieSchema);
  if (errors.length > 0) {
    errors.forEach(err => {
      const el = document.getElementById(`error-${err.field}`);
      if (el) { el.textContent = err.message; el.classList.remove('hidden'); }
    });
    return;
  }

  try {
    let response;
    let result;

    if (editingId) {
      // UPDATE existing movie via PUT
      response = await fetch(`${API_BASE_URL}/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      if (!response.ok) throw new Error("Update failed");
      result = await response.json();

      // Update local state array
      const idx = movies.findIndex(m => m.id === editingId);
      if (idx !== -1) movies[idx] = result;

      showToast("Masterpiece updated in archive");
    } else {
      // CREATE new movie via POST
      response = await fetch(API_BASE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      if (!response.ok) throw new Error("Create failed");
      result = await response.json();

      // Add server-generated object to local list
      movies.unshift(result);
      showToast("New masterpiece saved to archive");
    }

    updateUI(); // Refresh the grid
    closeModal(movieModal);
  } catch (err) {
    console.error("API Error:", err);
    showToast(`Operation failed: ${err.message}`, "error");
  }
});

/**
 * Resets error messages in the form.
 */
function clearErrors() {
  document.querySelectorAll('[id^="error-"]').forEach(el => el.classList.add('hidden'));
}

// ============================================
// DELETE LOGIC
// ============================================

/**
 * Sets the delete target and shows confirmation modal.
 * @param {string} id - The ID of the movie to delete.
 */
function confirmDelete(id) {
  deleteTargetId = id;
  const movie = movies.find(m => m.id === id);
  document.getElementById('deleteMovieName').textContent = `"${movie.title}"`;
  openModal(confirmModal);
}

window.confirmDelete = confirmDelete;

/**
 * Executes the delete operation via API.
 */
confirmDeleteBtn.addEventListener('click', async () => {
  if (!deleteTargetId) return;

  try {
    // Send DELETE request to server
    const res = await fetch(`${API_BASE_URL}/${deleteTargetId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error("Delete failed");

    // Remove from local state
    movies = movies.filter(m => m.id !== deleteTargetId);
    updateUI();
    closeModal(confirmModal);
    showToast("Movie removed from JSON archive.");
    deleteTargetId = null;
  } catch (err) {
    showToast("Delete failed", "error");
  }
});

// ============================================
// UTILITIES
// ============================================

/**
 * Displays a temporary toast notification.
 * @param {string} msg - The message to show.
 * @param {string} type - Toast type ('success' or 'error').
 */
function showToast(msg, type = "success") {
  const toast = document.createElement('div');
  toast.className = 'toast';
  if (type === "error") toast.style.borderLeft = "4px solid #cc0000";
  toast.textContent = msg;
  toastContainer.appendChild(toast);

  // Animate out and remove after 3 seconds
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ============================================
// INITIALIZATION & EVENT LISTENERS
// ============================================

// Top Bar Actions
document.getElementById('addMovieBtn').addEventListener('click', openAddModal);

// Search & Filtering Listeners
searchInput.addEventListener('input', () => filterAndSort());
genreFilter.addEventListener('change', () => filterAndSort());
sortFilter.addEventListener('change', () => filterAndSort());

// Initial Load on Page Startup
document.addEventListener('DOMContentLoaded', async () => {
  await loadSchema(); // Load validation rules first
  await loadMovies(); // Then load the data
});
