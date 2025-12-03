let todos = [];
let idCounter = 1;

function clone(todo) {
  return { ...todo };
}

function listTodos() {
  return todos.map(clone);
}

function createTodo(title) {
  const todo = { id: idCounter++, title: title.trim(), completed: false };
  todos.push(todo);
  return clone(todo);
}

function updateTodo(id, updates) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) throw new Error(`Todo ${id} not found`);

  if (typeof updates.title === "string") {
    const trimmed = updates.title.trim();
    if (!trimmed) throw new Error("Title is required");
    todo.title = trimmed;
  }
  if (typeof updates.completed === "boolean") {
    todo.completed = updates.completed;
  }

  return clone(todo);
}

function deleteTodo(id) {
  const index = todos.findIndex((t) => t.id === id);
  if (index === -1) throw new Error(`Todo ${id} not found`);
  todos.splice(index, 1);
}

module.exports = {
  listTodos,
  createTodo,
  updateTodo,
  deleteTodo,
};



