package com.wikilive.controller;

import com.wikilive.dto.PageSummaryResponse;
import com.wikilive.repo.WikiPageRepository;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/search")
public class SearchController {

    private final WikiPageRepository pages;

    public SearchController(WikiPageRepository pages) {
        this.pages = pages;
    }

    @GetMapping
    public List<PageSummaryResponse> search(@RequestParam String q) {
        return pages.searchByQuery(q).stream()
                .limit(20)
                .map(PageSummaryResponse::from)
                .toList();
    }
}
