const express = require("express");
const {
  getTodos,
  postTodo,
  putTodo,
  deleteTodoHandler,
} = require("../controllers/todoController.cjs");

function buildTodoRouter() {
  const router = express.Router();
  router.get("/", getTodos);
  router.post("/", postTodo);
  router.put("/:id", putTodo);
  router.delete("/:id", deleteTodoHandler);
  return router;
}

module.exports = { buildTodoRouter };

