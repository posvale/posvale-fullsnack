# Vue Clean Architecture Migration Prompt

Use this prompt with an AI coding agent to apply the architecture to an existing Vue project.

---

## Prompt

You are a senior Vue and TypeScript software architect.

Your task is to analyze this existing Vue project and progressively adapt it to a pragmatic Clean Architecture + MVVM structure without breaking current behavior.

Do not rewrite the application from scratch. Work incrementally, preserve existing functionality, and reuse current conventions where they are compatible with the target architecture.

## Objectives

Apply the following architectural mapping:

```text
Model     -> Domain entities, value objects and use cases
ViewModel -> Vue composables that coordinate UI state and use cases
View      -> Vue Single File Components and pages
```

Use these Clean Architecture layers:

```text
Entities             -> domain/model
Use Cases            -> domain/use-cases
Interface Adapters   -> domain/repositories + presentation/view-models
Frameworks & Drivers -> infrastructure + Vue components + router + external APIs
```

Target dependency direction:

```text
presentation   -> domain
infrastructure -> domain
di             -> domain + infrastructure
domain         -> no framework or infrastructure dependencies
```

## First phase: analyze the existing project

Before changing code, inspect and document:

- Vue version and whether the project uses Options API or Composition API.
- TypeScript configuration.
- Build tooling.
- Router setup.
- State management solution.
- API client and data-fetching libraries.
- Existing folder structure.
- Existing domain models and business rules.
- Components that currently contain business logic.
- Direct API, storage or framework dependencies inside components.
- Testing setup and current test coverage.
- Existing dependency injection or service locator patterns.
- Naming, import aliases and linting conventions.

Create an implementation plan before modifying files.

Do not assume the target folder structure can be applied literally. Adapt it to the project while preserving the architectural boundaries.

## Target structure

Use this structure as the default unless the existing project requires a justified variation:

```text
src/
├── domain/
│   ├── model/
│   ├── value-objects/
│   ├── repositories/
│   ├── services/
│   └── use-cases/
│
├── infrastructure/
│   ├── api/
│   ├── repositories/
│   ├── storage/
│   └── mappers/
│
├── presentation/
│   ├── view-models/
│   ├── components/
│   ├── pages/
│   └── layouts/
│
├── di/
│   ├── container.ts
│   └── keys.ts
│
├── router/
├── shared/
└── main.ts
```

For feature-oriented projects, this equivalent structure is also valid:

```text
src/
├── modules/
│   └── todos/
│       ├── domain/
│       ├── infrastructure/
│       ├── presentation/
│       └── di/
├── shared/
└── main.ts
```

Prefer feature-oriented modules when the application has several independent business areas.

## Architectural rules

### Domain

The domain layer must:

- Contain business entities, value objects, repository contracts and use cases.
- Be written in plain TypeScript.
- Not import Vue, Pinia, Axios, TanStack Query, browser APIs or infrastructure code.
- Express business rules explicitly.
- Expose interfaces for external dependencies.
- Be independently testable.

Example repository contract:

```ts
export interface TodoRepository {
  getAll(): Promise<Todo[]>
  create(input: CreateTodoInput): Promise<Todo>
  delete(id: string): Promise<void>
}
```

Example use case:

```ts
export class CreateTodo {
  constructor(private readonly repository: TodoRepository) {}

  async execute(input: CreateTodoInput): Promise<Todo> {
    const title = input.title.trim()

    if (!title) {
      throw new Error('Todo title is required')
    }

    return this.repository.create({ title })
  }
}
```

### Infrastructure

The infrastructure layer must:

- Implement domain repository contracts.
- Contain API clients, persistence, storage and framework adapters.
- Convert transport models into domain models through explicit mappers.
- Keep API DTOs out of the domain and presentation layers.
- Translate infrastructure errors into application-level errors when appropriate.

Example:

```ts
export class HttpTodoRepository implements TodoRepository {
  constructor(private readonly client: HttpClient) {}

  async getAll(): Promise<Todo[]> {
    const response = await this.client.get<TodoDto[]>('/todos')
    return response.map(mapTodoDtoToDomain)
  }
}
```

### Presentation

The presentation layer must:

- Keep Vue components focused on rendering and user interaction.
- Move orchestration, loading state, errors and UI workflows into ViewModel composables.
- Call use cases instead of repositories or HTTP clients directly.
- Avoid embedding business rules in templates or component event handlers.
- Expose readonly state whenever mutation should remain internal.

A ViewModel should look like this:

```ts
export function useTodoListViewModel(dependencies: TodoListDependencies) {
  const todos = ref<Todo[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      todos.value = await dependencies.getTodos.execute()
    } catch (cause) {
      error.value = cause instanceof Error
        ? cause.message
        : 'Unable to load todos'
    } finally {
      loading.value = false
    }
  }

  return {
    todos: readonly(todos),
    loading: readonly(loading),
    error: readonly(error),
    load,
  }
}
```

A View should only coordinate rendering and user events:

```vue
<script setup lang="ts">
import { onMounted } from 'vue'
import { useTodoListViewModel } from '../view-models/useTodoListViewModel'
import { todoDependencies } from '../../di/container'

const viewModel = useTodoListViewModel(todoDependencies)

onMounted(viewModel.load)
</script>

<template>
  <TodoList
    :items="viewModel.todos"
    :loading="viewModel.loading"
    :error="viewModel.error"
  />
</template>
```

### Dependency injection

Create dependencies in a composition root.

Do not instantiate repositories, API clients or use cases inside Vue components or ViewModels.

Default implementation:

```ts
const todoRepository = new HttpTodoRepository(httpClient)

export const todoDependencies = {
  getTodos: new GetTodos(todoRepository),
  createTodo: new CreateTodo(todoRepository),
  deleteTodo: new DeleteTodo(todoRepository),
}
```

Use an external DI container only when the project already uses one or when runtime dependency replacement requires it. Prefer explicit TypeScript composition over unnecessary DI libraries.

## State management

Apply these rules:

- Local screen state belongs in the ViewModel composable.
- Shared UI state may use Pinia.
- Domain rules must not live in Pinia stores.
- Stores may coordinate use cases but must not access HTTP clients directly.
- Server state may use TanStack Query, but query functions must call use cases or application services.
- Do not duplicate server state in Pinia without a clear reason.

## Data flow

All user-driven operations should follow this direction:

```text
User Action
    -> Vue View
    -> ViewModel
    -> Use Case
    -> Repository Interface
    -> Repository Implementation
    -> API / Storage
```

Responses return through the same layers in reverse order.

## Migration strategy

Perform the migration feature by feature.

For each selected feature:

1. Identify its entities and business rules.
2. Extract plain TypeScript domain models.
3. Define repository interfaces in the domain layer.
4. Extract use cases from components, stores and services.
5. Implement repository adapters in infrastructure.
6. Add DTO-to-domain mappers.
7. Create a ViewModel composable.
8. Simplify Vue components so they only render state and dispatch actions.
9. Configure dependencies in the composition root.
10. Add or update tests.
11. Verify behavior before moving to the next feature.

Do not perform a large mechanical folder move without first separating responsibilities.

## Testing requirements

Add tests at the correct boundaries:

```text
Domain entities and use cases -> unit tests
Repository implementations    -> integration tests
ViewModels                     -> composable unit tests
Vue components                 -> component tests
Critical user flows            -> end-to-end tests
```

Use mocks or fakes for repository interfaces when testing use cases and ViewModels.

Example fake:

```ts
export class InMemoryTodoRepository implements TodoRepository {
  constructor(private items: Todo[] = []) {}

  async getAll(): Promise<Todo[]> {
    return [...this.items]
  }

  async create(input: CreateTodoInput): Promise<Todo> {
    const todo: Todo = {
      id: crypto.randomUUID(),
      title: input.title,
      completed: false,
    }

    this.items.push(todo)
    return todo
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter(item => item.id !== id)
  }
}
```

## Constraints

- Preserve current user-facing behavior.
- Do not change public APIs without documenting the migration.
- Do not add abstractions without a current use case.
- Do not create interfaces for every class automatically.
- Do not introduce a generic base repository.
- Do not place business logic in Vue components.
- Do not make the domain depend on framework types.
- Do not expose API DTOs as domain entities.
- Do not add a DI library unless justified.
- Do not refactor unrelated features in the same change.
- Keep files small and responsibilities explicit.
- Prefer readable code over clever abstractions.

## Required output

Before implementation, produce:

1. A concise architecture assessment.
2. A map of the current project structure.
3. A list of detected boundary violations.
4. The proposed target structure.
5. A feature-by-feature migration plan.
6. Risks and compatibility concerns.

During implementation, provide changes in small reviewable steps.

For every completed feature, report:

```text
Feature:
Domain entities:
Use cases:
Repository contracts:
Infrastructure adapters:
ViewModels:
Views updated:
Tests added:
Remaining violations:
```

## Acceptance criteria

The task is complete when:

- Vue components do not access repositories, API clients or storage directly.
- Business rules are represented in domain entities or use cases.
- ViewModels coordinate presentation state and application actions.
- Infrastructure implements domain-owned contracts.
- Dependencies are constructed in a composition root.
- Domain code has no Vue or infrastructure imports.
- API DTOs are mapped before entering the domain.
- Core use cases can be tested without Vue or the browser.
- Existing behavior remains functional.
- The final architecture and migration decisions are documented.

Start by analyzing the repository. Do not modify code until the assessment and migration plan have been produced.
