const listEl = document.getElementById("todo-list");
const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const statusEl = document.getElementById("status");

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || response.statusText);
  }
  return response.json();
}

async function loadTodos() {
  setStatus("Loading todos...");
  try {
    const data = await request("/api/todos");
    renderTodos(data.todos ?? []);
    setStatus(`Loaded ${data.todos?.length ?? 0} todos.`);
  } catch (error) {
    setStatus(`Failed to load todos: ${error.message}`);
  }
}

function renderTodos(todos) {
  listEl.innerHTML = "";
  if (!todos.length) {
    const empty = document.createElement("li");
    empty.textContent = "No todos yet.";
    empty.className = "todo-row";
    listEl.appendChild(empty);
    return;
  }
  todos.forEach((todo) => {
    const row = document.createElement("li");
    row.className = `todo-row ${todo.completed ? "completed" : ""}`;
    row.innerHTML = `
      <span>${todo.title}</span>
      <div class="todo-actions">
        <button data-action="toggle">${todo.completed ? "Mark Active" : "Complete"}</button>
        <button data-action="edit">Rename</button>
        <button data-action="delete">Delete</button>
      </div>
    `;
    row.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => handleAction(todo, btn.dataset.action));
    });
    listEl.appendChild(row);
  });
}

async function handleAction(todo, action) {
  try {
    if (action === "toggle") {
      await request(`/api/todos/${todo.id}`, {
        method: "PUT",
        body: JSON.stringify({ completed: !todo.completed }),
      });
      setStatus(`Toggled todo #${todo.id}.`);
    } else if (action === "edit") {
      const next = prompt("Update title", todo.title);
      if (!next) return;
      await request(`/api/todos/${todo.id}`, {
        method: "PUT",
        body: JSON.stringify({ title: next }),
      });
      setStatus(`Updated todo #${todo.id}.`);
    } else if (action === "delete") {
      const confirmed = confirm(`Delete "${todo.title}"?`);
      if (!confirmed) return;
      await request(`/api/todos/${todo.id}`, { method: "DELETE" });
      setStatus(`Deleted todo #${todo.id}.`);
    }
    await loadTodos();
  } catch (error) {
    setStatus(error.message);
  }
}

function setStatus(message) {
  statusEl.textContent = message;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  try {
    await request("/api/todos", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    input.value = "";
    setStatus("Todo created.");
    await loadTodos();
  } catch (error) {
    setStatus(`Create failed: ${error.message}`);
  }
});

loadTodos();



