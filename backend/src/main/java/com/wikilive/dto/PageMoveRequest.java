package com.wikilive.dto;

import java.util.UUID;

/**
 * Request to move a page under a new parent, optionally after a specific sibling.
 *
 * <p>Semantics:
 * <ul>
 *   <li>{@code parentId == null} → move to root level.</li>
 *   <li>{@code afterSiblingId == null} → place as the first child under the
 *       target parent (smallest sort_index).</li>
 *   <li>{@code afterSiblingId != null} → place immediately after that sibling.
 *       The sibling must share the same parent as the target parent, otherwise
 *       the request is rejected.</li>
 * </ul>
 */
public record PageMoveRequest(
        UUID parentId,
        UUID afterSiblingId
) {}
