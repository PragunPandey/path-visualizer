"use client"

import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Play, Pause, RotateCcw, Trash2 } from "lucide-react"

type CellType = "empty" | "wall" | "start" | "end" | "visited" | "path"

interface Cell {
  row: number
  col: number
  type: CellType
  distance: number
  previousCell: Cell | null
}

type Algorithm = "dijkstra" | "bfs" | "dfs" | "astar"

const ROWS = 20
const COLS = 40

export default function GraphVisualizer() {
  const [grid, setGrid] = useState<Cell[][]>([])
  const [isRunning, setIsRunning] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [algorithm, setAlgorithm] = useState<Algorithm>("dijkstra")
  const [speed, setSpeed] = useState([50])
  const [isDrawing, setIsDrawing] = useState(false)
  const [drawMode, setDrawMode] = useState<"wall" | "start" | "end">("wall")
  const [stats, setStats] = useState({ visited: 0, pathLength: 0, time: 0 })
  const animationRef = useRef<NodeJS.Timeout | null>(null)
  const startTimeRef = useRef<number>(0)
  const isPausedRef = useRef(false)
  const animationStateRef = useRef<{
    visitedInOrder: Cell[]
    endCell: Cell
    currentIndex: number
    visitedCount: number
  } | null>(null)

  // Initialize grid
  useEffect(() => {
    initializeGrid()
  }, [])

  useEffect(() => {
    isPausedRef.current = isPaused
  }, [isPaused])

  const initializeGrid = () => {
    const newGrid: Cell[][] = []
    for (let row = 0; row < ROWS; row++) {
      const currentRow: Cell[] = []
      for (let col = 0; col < COLS; col++) {
        let type: CellType = "empty"
        if (row === 10 && col === 10) type = "start"
        if (row === 10 && col === 30) type = "end"

        currentRow.push({
          row,
          col,
          type,
          distance: Number.POSITIVE_INFINITY,
          previousCell: null,
        })
      }
      newGrid.push(currentRow)
    }
    setGrid(newGrid)
    setStats({ visited: 0, pathLength: 0, time: 0 })
    setIsRunning(false)
    setIsPaused(false)
    animationStateRef.current = null
  }

  const handleMouseDown = (row: number, col: number) => {
    if (isRunning && !isPaused) return
    const cell = grid[row][col]

    if (cell.type === "start" || cell.type === "end") {
      setDrawMode(cell.type)
      setIsDrawing(true)
      // Don't call updateCell here - let dragging handle it
      return
    }

    setIsDrawing(true)
    updateCell(row, col)
  }

  const handleMouseEnter = (row: number, col: number) => {
    if (!isDrawing || (isRunning && !isPaused)) return
    updateCell(row, col)
  }

  const handleMouseUp = () => {
    setIsDrawing(false)
    if (drawMode === "start" || drawMode === "end") {
      setDrawMode("wall")
    }
  }

  const updateCell = (row: number, col: number) => {
    const newGrid = grid.map((r) => r.map((c) => ({ ...c })))
    const cell = newGrid[row][col]

    if (drawMode === "start" || drawMode === "end") {
      // Remove existing start/end
      newGrid.forEach((r) =>
        r.forEach((c) => {
          if (c.type === drawMode) c.type = "empty"
        }),
      )
      cell.type = drawMode
    } else if (cell.type !== "start" && cell.type !== "end") {
      cell.type = cell.type === "wall" ? "empty" : "wall"
    }

    setGrid(newGrid)
  }

  const clearPath = () => {
    if (isRunning) {
      setIsRunning(false)
      setIsPaused(false)
      animationStateRef.current = null
    }

    const newGrid = grid.map((row) =>
      row.map((cell) => ({
        ...cell,
        type: cell.type === "visited" || cell.type === "path" ? "empty" : cell.type,
        distance: Number.POSITIVE_INFINITY,
        previousCell: null,
      })),
    )
    setGrid(newGrid)
    setStats({ visited: 0, pathLength: 0, time: 0 })
  }

  const clearWalls = () => {
    if (isRunning) {
      setIsRunning(false)
      setIsPaused(false)
      animationStateRef.current = null
    }

    const newGrid = grid.map((row) =>
      row.map((cell) => ({
        ...cell,
        type: cell.type === "wall" ? "empty" : cell.type,
      })),
    )
    setGrid(newGrid)
  }

  const getNeighbors = (cell: Cell, grid: Cell[][]): Cell[] => {
    const neighbors: Cell[] = []
    const { row, col } = cell

    if (row > 0) neighbors.push(grid[row - 1][col])
    if (row < ROWS - 1) neighbors.push(grid[row + 1][col])
    if (col > 0) neighbors.push(grid[row][col - 1])
    if (col < COLS - 1) neighbors.push(grid[row][col + 1])

    return neighbors.filter((n) => n.type !== "wall")
  }

  const heuristic = (cell: Cell, endCell: Cell): number => {
    return Math.abs(cell.row - endCell.row) + Math.abs(cell.col - endCell.col)
  }

  const togglePause = () => {
    if (isRunning && !isPaused) {
      setIsPaused(true)
    } else if (isRunning && isPaused) {
      setIsPaused(false)
      // Resume animation from where it left off
      if (animationStateRef.current) {
        continueAnimation()
      }
    }
  }

  const runAlgorithm = async () => {
    if (isRunning && isPaused) {
      togglePause()
      return
    }

    if (isRunning && !isPaused) {
      togglePause()
      return
    }

    clearPath()
    setIsRunning(true)
    setIsPaused(false)
    startTimeRef.current = Date.now()

    const startCell = grid.flat().find((cell) => cell.type === "start")
    const endCell = grid.flat().find((cell) => cell.type === "end")

    if (!startCell || !endCell) return

    let visitedInOrder: Cell[] = []

    switch (algorithm) {
      case "dijkstra":
        visitedInOrder = dijkstra(startCell, endCell)
        break
      case "bfs":
        visitedInOrder = bfs(startCell, endCell)
        break
      case "dfs":
        visitedInOrder = dfs(startCell, endCell)
        break
      case "astar":
        visitedInOrder = astar(startCell, endCell)
        break
    }

    animationStateRef.current = {
      visitedInOrder,
      endCell,
      currentIndex: 0,
      visitedCount: 0,
    }

    await animateAlgorithm(visitedInOrder, endCell)
  }

  const continueAnimation = async () => {
    if (!animationStateRef.current) return

    const { visitedInOrder, endCell, currentIndex, visitedCount } = animationStateRef.current
    await animateAlgorithm(visitedInOrder, endCell, currentIndex, visitedCount)
  }

  const dijkstra = (startCell: Cell, endCell: Cell): Cell[] => {
    const visitedInOrder: Cell[] = []
    startCell.distance = 0
    const unvisitedCells = grid.flat()

    while (unvisitedCells.length) {
      unvisitedCells.sort((a, b) => a.distance - b.distance)
      const closestCell = unvisitedCells.shift()!

      if (closestCell.type === "wall") continue
      if (closestCell.distance === Number.POSITIVE_INFINITY) break

      visitedInOrder.push(closestCell)
      if (closestCell === endCell) break

      const neighbors = getNeighbors(closestCell, grid)
      for (const neighbor of neighbors) {
        const distance = closestCell.distance + 1
        if (distance < neighbor.distance) {
          neighbor.distance = distance
          neighbor.previousCell = closestCell
        }
      }
    }

    return visitedInOrder
  }

  const bfs = (startCell: Cell, endCell: Cell): Cell[] => {
    const visitedInOrder: Cell[] = []
    const queue: Cell[] = [startCell]
    const visited = new Set<Cell>([startCell])

    while (queue.length > 0) {
      const current = queue.shift()!
      visitedInOrder.push(current)

      if (current === endCell) break

      const neighbors = getNeighbors(current, grid)
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor)
          neighbor.previousCell = current
          queue.push(neighbor)
        }
      }
    }

    return visitedInOrder
  }

  const dfs = (startCell: Cell, endCell: Cell): Cell[] => {
    const visitedInOrder: Cell[] = []
    const stack: Cell[] = [startCell]
    const visited = new Set<Cell>([startCell])

    while (stack.length > 0) {
      const current = stack.pop()!
      visitedInOrder.push(current)

      if (current === endCell) break

      const neighbors = getNeighbors(current, grid)
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor)
          neighbor.previousCell = current
          stack.push(neighbor)
        }
      }
    }

    return visitedInOrder
  }

  const astar = (startCell: Cell, endCell: Cell): Cell[] => {
    const visitedInOrder: Cell[] = []
    startCell.distance = 0
    const openSet: Cell[] = [startCell]
    const fScore = new Map<Cell, number>()
    fScore.set(startCell, heuristic(startCell, endCell))

    while (openSet.length > 0) {
      openSet.sort((a, b) => (fScore.get(a) || Number.POSITIVE_INFINITY) - (fScore.get(b) || Number.POSITIVE_INFINITY))
      const current = openSet.shift()!

      visitedInOrder.push(current)
      if (current === endCell) break

      const neighbors = getNeighbors(current, grid)
      for (const neighbor of neighbors) {
        const tentativeGScore = current.distance + 1

        if (tentativeGScore < neighbor.distance) {
          neighbor.previousCell = current
          neighbor.distance = tentativeGScore
          fScore.set(neighbor, tentativeGScore + heuristic(neighbor, endCell))

          if (!openSet.includes(neighbor)) {
            openSet.push(neighbor)
          }
        }
      }
    }

    return visitedInOrder
  }

  const animateAlgorithm = async (visitedInOrder: Cell[], endCell: Cell, startIndex = 0, initialVisitedCount = 0) => {
    let visitedCount = initialVisitedCount

    for (let i = startIndex; i < visitedInOrder.length; i++) {
      while (isPausedRef.current) {
        if (animationStateRef.current) {
          animationStateRef.current.currentIndex = i
          animationStateRef.current.visitedCount = visitedCount
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }

      if (!animationStateRef.current) {
        return
      }

      const cell = visitedInOrder[i]
      if (cell.type !== "start" && cell.type !== "end") {
        visitedCount++
        setGrid((prev) => {
          const newGrid = prev.map((r) => r.map((c) => ({ ...c })))
          newGrid[cell.row][cell.col].type = "visited"
          return newGrid
        })
        setStats((prev) => ({ ...prev, visited: visitedCount }))
      }

      await new Promise((resolve) => setTimeout(resolve, 101 - speed[0]))
    }

    // Animate shortest path
    const path: Cell[] = []
    let current: Cell | null = endCell
    while (current !== null) {
      path.unshift(current)
      current = current.previousCell
    }

    for (let i = 0; i < path.length; i++) {
      while (isPausedRef.current) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }

      if (!animationStateRef.current) {
        return
      }

      const cell = path[i]
      if (cell.type !== "start" && cell.type !== "end") {
        setGrid((prev) => {
          const newGrid = prev.map((r) => r.map((c) => ({ ...c })))
          newGrid[cell.row][cell.col].type = "path"
          return newGrid
        })
      }

      await new Promise((resolve) => setTimeout(resolve, 50))
    }

    const timeTaken = ((Date.now() - startTimeRef.current) / 1000).toFixed(2)
    setStats((prev) => ({ ...prev, pathLength: path.length - 2, time: Number.parseFloat(timeTaken) }))
    setIsRunning(false)
    setIsPaused(false)
    animationStateRef.current = null
  }

  const getCellClassName = (cell: Cell): string => {
    const base = "w-full h-full border border-border/30 transition-colors duration-200"
    switch (cell.type) {
      case "start":
        return `${base} bg-start`
      case "end":
        return `${base} bg-end`
      case "wall":
        return `${base} bg-wall`
      case "visited":
        return `${base} bg-visited`
      case "path":
        return `${base} bg-path`
      default:
        return `${base} bg-card hover:bg-muted`
    }
  }

  return (
    <div className="container mx-auto p-4 md:p-8 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-2 text-balance">Pathfinding Visualizer</h1>
        <p className="text-muted-foreground text-lg">
          Interactive visualization of graph traversal and pathfinding algorithms
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <Card className="p-4">
            <div
              className="grid gap-px bg-border"
              style={{
                gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
                aspectRatio: `${COLS}/${ROWS}`,
              }}
              onMouseLeave={handleMouseUp}
            >
              {grid.map((row, rowIdx) =>
                row.map((cell, colIdx) => (
                  <div
                    key={`${rowIdx}-${colIdx}`}
                    className={getCellClassName(cell)}
                    onMouseDown={() => handleMouseDown(rowIdx, colIdx)}
                    onMouseEnter={() => handleMouseEnter(rowIdx, colIdx)}
                    onMouseUp={handleMouseUp}
                  />
                )),
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Visited Nodes</p>
                <p className="text-2xl font-mono font-bold text-foreground">{stats.visited}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Path Length</p>
                <p className="text-2xl font-mono font-bold text-foreground">{stats.pathLength}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Time Elapsed</p>
                <p className="text-2xl font-mono font-bold text-foreground">{stats.time}s</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Algorithm</p>
                <p className="text-base font-medium text-foreground capitalize">{algorithm}</p>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4 space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Algorithm</label>
              <Select
                value={algorithm}
                onValueChange={(v) => setAlgorithm(v as Algorithm)}
                disabled={isRunning && !isPaused}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dijkstra">Dijkstra&apos;s Algorithm</SelectItem>
                  <SelectItem value="astar">A* Search</SelectItem>
                  <SelectItem value="bfs">Breadth-First Search</SelectItem>
                  <SelectItem value="dfs">Depth-First Search</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Speed: {speed[0]}%</label>
              <Slider
                value={speed}
                onValueChange={setSpeed}
                min={1}
                max={100}
                step={1}
                disabled={isRunning && !isPaused}
              />
            </div>

            <div className="pt-2 space-y-2">
              <Button onClick={runAlgorithm} className="w-full" size="lg">
                {isRunning ? (
                  isPaused ? (
                    <>
                      <Play className="mr-2 h-4 w-4" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="mr-2 h-4 w-4" /> Pause
                    </>
                  )
                ) : (
                  <>
                    <Play className="mr-2 h-4 w-4" /> Visualize
                  </>
                )}
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button onClick={clearPath} variant="outline" disabled={isRunning && !isPaused}>
                  <RotateCcw className="mr-2 h-4 w-4" /> Clear Path
                </Button>
                <Button onClick={clearWalls} variant="outline" disabled={isRunning && !isPaused}>
                  <Trash2 className="mr-2 h-4 w-4" /> Clear Walls
                </Button>
              </div>

              <Button
                onClick={initializeGrid}
                variant="outline"
                className="w-full bg-transparent"
                disabled={isRunning && !isPaused}
              >
                Reset Grid
              </Button>
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="font-semibold text-foreground">Legend</h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-start border border-border rounded-sm" />
                <span className="text-foreground">Start Node</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-end border border-border rounded-sm" />
                <span className="text-foreground">End Node</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-wall border border-border rounded-sm" />
                <span className="text-foreground">Wall</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-visited border border-border rounded-sm" />
                <span className="text-foreground">Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-path border border-border rounded-sm" />
                <span className="text-foreground">Shortest Path</span>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="font-semibold text-foreground mb-2">Instructions</h3>
            <ul className="text-sm text-muted-foreground space-y-1.5 leading-relaxed">
              <li>• Click and drag to draw walls</li>
              <li>• Drag start/end nodes to reposition</li>
              <li>• Select an algorithm and click Visualize</li>
              <li>• Watch the algorithm find the shortest path</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
