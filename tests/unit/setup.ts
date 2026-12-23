// Gives every unit test an in-memory IndexedDB (indexedDB, IDBKeyRange, …) so Dexie code in
// src/db runs under Node. Each test file gets a fresh worker, hence a fresh database.
import 'fake-indexeddb/auto';
