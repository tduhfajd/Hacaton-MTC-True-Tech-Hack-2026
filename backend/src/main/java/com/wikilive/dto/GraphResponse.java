package com.wikilive.dto;

import java.util.List;
import java.util.UUID;

public record GraphResponse(List<GraphNode> nodes, List<GraphEdge> edges) {

    public record GraphNode(UUID id, String title, int linkCount) {}

    public record GraphEdge(UUID from, UUID to) {}
}
