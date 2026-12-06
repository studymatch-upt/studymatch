package com.qs.groupmatcher.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Adds basic security headers to every API response (Sprint 3 security assessment, OWASP ZAP findings).
 *
 * <ul>
 *   <li>{@code X-Content-Type-Options: nosniff} - browsers must not guess the content type of a response</li>
 *   <li>{@code Cache-Control: no-store} - responses contain personal data (grades, profiles) and must not be cached</li>
 *   <li>{@code X-Frame-Options: DENY} - responses cannot be embedded in a frame (clickjacking)</li>
 * </ul>
 */
@Component
public class SecurityHeadersFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Frame-Options", "DENY");
        chain.doFilter(request, response);
    }
}