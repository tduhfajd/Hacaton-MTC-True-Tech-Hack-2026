package com.wikilive.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record TableSummaryDto(String id, String name, String defaultViewId) {}
