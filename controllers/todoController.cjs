const {
  listTodos,
  createTodo,
  updateTodo,
  deleteTodo,
} = require("../todoStore.cjs");

function sendBadRequest(res, message) {
  return res.status(400).json({ error: message });
}

function getTodos(_req, res) {
  res.json({ todos: listTodos() });
}

function postTodo(req, res) {
  const title = (req.body?.title ?? "").trim();
  if (!title) {
    return sendBadRequest(res, "Title is required");
  }
  try {
    const todo = createTodo(title);
    res.status(201).json({ todo });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

function putTodo(req, res) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return sendBadRequest(res, "Invalid id");
  }
  try {
    const todo = updateTodo(id, {
      title: req.body?.title,
      completed: req.body?.completed,
    });
    res.json({ todo });
  } catch (error) {
    const status = error.message.includes("not found") ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
}

function deleteTodoHandler(req, res) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return sendBadRequest(res, "Invalid id");
  }
  try {
    deleteTodo(id);
    res.json({ success: true });
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
}

module.exports = {
  getTodos,
  postTodo,
  putTodo,
  deleteTodoHandler,
};

